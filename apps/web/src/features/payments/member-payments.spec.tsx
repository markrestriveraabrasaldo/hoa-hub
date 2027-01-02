import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  answer,
  done,
  openApp,
  refused,
  signedIn,
  signedInAsGuard,
  stubBackend,
} from '../../test/open-app.tsx';
import { pickDate, sentDate } from '../../test/pick-date.ts';

const OWN = 'GET bills/own?page=1&pageSize=50';
const HISTORY = 'GET lots/14/payments?page=1&pageSize=50';
const REFUNDS = 'GET lots/14/refunds?page=1&pageSize=50';
const SUBMIT = 'POST lots/14/payments';
const BILLS = {
  lot: { id: 14, name: 'Phase 2, Lot 14' },
  currency: 'PHP',
  balance: 150_000,
  credit: 0,
  refundRequested: false,
  total: 0,
  items: [],
  toPay: {
    today: '2026-12-31',
    beingChecked: null,
    overdue: null,
    next: null,
    nextDues: null,
  },
};
const ABOUT = {
  lot: BILLS.lot,
  hoaName: 'Greenfield Village',
  currency: 'PHP',
  balance: 150_000,
  credit: 0,
  partialPaymentsAllowed: true,
  paymentDetails: 'GCash: 0917 000 0000\nCash: admin office',
};
const WAITING = {
  id: 7,
  status: 'pending',
  amountClaimed: 150_000,
  amountReceived: null,
  currency: 'PHP',
  paidOn: '2026-12-11',
  method: 'gcash',
  referenceNumber: '1029 3847 5561',
  extraMoney: 'credit',
  hasReceipt: false,
  receiptType: null,
  rejectionReason: null,
  reversalReason: null,
  version: 3,
  timeZone: 'Asia/Manila',
  recordedByAdmin: false,
  submittedAt: '2026-12-11T10:12:00.000Z',
  reviewedAt: null,
  cancelledAt: null,
  reversedAt: null,
  usedFor: [],
};

const heading = (name: string) => screen.findByRole('heading', { level: 1, name });
const photo = (name = 'receipt.png', size = 20) => {
  const file = new File(['made up'], name, { type: 'image/png' });
  Object.defineProperty(file, 'size', { value: size });
  return file;
};

function open(address: string, replies: Parameters<typeof stubBackend>[0] = {}) {
  const backend = stubBackend({
    'GET auth/me': signedIn,
    [OWN]: answer(BILLS),
    'GET payment-page': answer(ABOUT),
    'GET payments/7': answer(WAITING),
    [HISTORY]: answer({ total: 1, items: [WAITING] }),
    [REFUNDS]: answer({ total: 0, items: [] }),
    [SUBMIT]: answer({ id: 7 }),
    'PATCH payments/7': done,
    'POST payments/7/cancel': done,
    ...replies,
  });
  return { ...backend, ...openApp(address) };
}

async function fillIn(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText('Amount paid'), '1500');
  await pickDate(user, 'Date paid', '2026-12-11');
}
const press = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
  await user.click(screen.getByRole('button', { name }));
};

describe('paying', () => {
  it('goes from the bills to where to pay and what is owed', async () => {
    const { user, address } = open('/bills');

    await user.click(await screen.findByRole('link', { name: 'Submit a payment' }));

    expect(await heading('Submit payment')).toBeVisible();
    expect(address()).toBe('/bills/pay');
    expect(await screen.findByText('0917 000 0000')).toBeVisible();
    expect(screen.getByText('Cash: admin office')).toBeVisible();
    expect(screen.getByLabelText('Amount paid')).toHaveAccessibleDescription(
      'Owed now: ₱1,500.00.',
    );
  });

  it('Copy a number: copies only the number, and says so', async () => {
    const { user } = open('/bills/pay');
    await user.click(await screen.findByRole('button', { name: 'Copy 0917 000 0000' }));
    expect(await screen.findByText('0917 000 0000 is copied.')).toBeInTheDocument();
    expect(screen.getByText('Copied')).toBeVisible();
    expect(await navigator.clipboard.readText()).toBe('09170000000');
    expect(screen.getAllByRole('button', { name: /^Copy/ })).toHaveLength(1);
  });

  it('Cannot copy: says to do it by hand', async () => {
    const { user } = open('/bills/pay');
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new Error('No'));
    await user.click(await screen.findByRole('button', { name: 'Copy 0917 000 0000' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be copied');
    expect(screen.queryByText('Copied')).toBeNull();
  });

  it('says that the HOA asks for the full amount', async () => {
    open('/bills/pay', {
      'GET payment-page': answer({ ...ABOUT, partialPaymentsAllowed: false }),
    });

    expect(await screen.findByLabelText('Amount paid')).toHaveAccessibleDescription(
      'Owed now: ₱1,500.00. Your HOA asks for the full amount.',
    );
  });

  it('has no form until the HOA says where to pay', async () => {
    open('/bills/pay', { 'GET payment-page': answer({ ...ABOUT, paymentDetails: null }) });

    expect(await screen.findByRole('alert')).toHaveTextContent('hasn’t set up payments yet');
    expect(screen.queryByRole('button', { name: 'Send for review' })).toBeNull();
  });

  it('sends a payment with a reference number and shows that it waits', async () => {
    const { user, sent, address } = open('/bills/pay');
    await fillIn(user);
    await user.selectOptions(screen.getByLabelText('Method'), 'Bank transfer');
    await user.type(screen.getByLabelText('Reference number'), '1029 3847 5561');
    await user.click(screen.getByLabelText('Refund me'));
    await press(user, 'Send for review');

    expect(await heading('Sent for review')).toBeVisible();
    expect(address()).toBe('/bills/payments/7');
    expect(sent[SUBMIT]).toEqual([
      {
        amount: '1500',
        paidOn: '2026-12-11',
        method: 'bank_transfer',
        referenceNumber: '1029 3847 5561',
        extraMoney: 'refund',
        submissionKey: expect.stringMatching(/^[\da-f-]{36}$/),
      },
    ]);
  });

  it('sends the photo and shows which one is picked', async () => {
    const { user, sent } = open('/bills/pay');
    await fillIn(user);
    await user.upload(screen.getByLabelText('Add receipt photo'), photo());
    expect(screen.getByText('receipt.png')).toBeVisible();
    await press(user, 'Send for review');

    await heading('Sent for review');
    expect(sent[SUBMIT]?.[0]).toMatchObject({ receipt: expect.any(File) });
  });

  it('does not upload a file that is too large', async () => {
    const { user, sent } = open('/bills/pay');
    await fillIn(user);
    await user.upload(
      screen.getByLabelText('Add receipt photo'),
      photo('big.png', 10 * 1024 * 1024 + 1),
    );
    await press(user, 'Send for review');

    expect(await screen.findByText('Use a file of at most 10 MB.')).toBeVisible();
    expect(sent[SUBMIT]).toBeUndefined();
  });

  it('shows a problem beside its field, and tries again with the same key', async () => {
    const { user, sent, replies } = open('/bills/pay', {
      [SUBMIT]: refused(400, 'invalid_input', 'Check the form.', [
        { field: 'referenceNumber', message: 'This reference number was already used.' },
      ]),
    });
    await fillIn(user);
    await user.type(screen.getByLabelText('Reference number'), '1');
    await press(user, 'Send for review');

    await waitFor(() => {
      expect(screen.getByLabelText('Reference number')).toHaveAccessibleDescription(
        'This reference number was already used.',
      );
    });
    expect(screen.getByLabelText('Amount paid')).toHaveValue('1500');
    replies[SUBMIT] = answer({ id: 7 });
    await press(user, 'Send for review');

    await heading('Sent for review');
    const keys = sent[SUBMIT]?.map((body) => Object(body).submissionKey as unknown);
    expect(keys).toHaveLength(2);
    expect(new Set(keys).size).toBe(1);
  });

  it('says so when the receipt could not be saved', async () => {
    const { user } = open('/bills/pay', {
      [SUBMIT]: refused(503, 'receipt_not_saved', 'We couldn’t save your receipt.'),
    });
    await fillIn(user);
    await press(user, 'Send for review');

    expect(await screen.findByRole('alert')).toHaveTextContent('We couldn’t save your receipt.');
  });

  it('is for members only', async () => {
    const { address } = open('/bills/pay', { 'GET auth/me': signedInAsGuard });

    await waitFor(() => {
      expect(address()).not.toBe('/bills/pay');
    });
  });
});

describe('the payments of a lot', () => {
  it('are listed with how each is doing', async () => {
    const items = [
      WAITING,
      { ...WAITING, id: 6, status: 'approved', amountReceived: 100_000, referenceNumber: null },
      { ...WAITING, id: 5, status: 'rejected', rejectionReason: 'Not found', method: 'cash' },
      { ...WAITING, id: 4, status: 'cancelled' },
    ];
    const { user, address } = open('/bills', { [HISTORY]: answer({ total: 4, items }) });

    await user.click(await screen.findByRole('link', { name: 'Payments' }));

    const list = await screen.findByRole('list', { name: 'Payments' });
    expect(address()).toBe('/bills/payments');
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((row) => row.textContent),
    ).toEqual([
      'GCash₱1,500.00paid Dec 11, 2026 · 1029 3847 5561DetailsWaiting',
      'GCash₱1,000.00paid Dec 11, 2026DetailsApproved',
      'Cash₱1,500.00paid Dec 11, 2026 · 1029 3847 5561DetailsRejected',
      'GCash₱1,500.00paid Dec 11, 2026 · 1029 3847 5561DetailsCancelled',
    ]);
  });

  it('can be empty', async () => {
    open('/bills/payments', { [HISTORY]: answer({ total: 0, items: [] }) });

    expect(await screen.findByText('No payments yet.')).toBeVisible();
  });
});

describe('one payment', () => {
  it('is cancelled after asking', async () => {
    const { user, sent, replies } = open('/bills/payments/7');
    await heading('Sent for review');

    await press(user, 'Cancel payment');
    await press(user, 'Keep it');
    expect(sent['POST payments/7/cancel']).toBeUndefined();
    await press(user, 'Cancel payment');
    replies['GET payments/7'] = answer({ ...WAITING, status: 'cancelled' });
    await press(user, 'Yes, cancel it');

    expect(await heading('Payment cancelled')).toBeVisible();
    expect(sent['POST payments/7/cancel']).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Cancel payment' })).toBeNull();
  });

  it('shows why it was rejected, and cannot be changed then', async () => {
    const rejected = { ...WAITING, status: 'rejected', rejectionReason: 'No matching transfer' };
    open('/bills/payments/7', { 'GET payments/7': answer(rejected) });

    expect(await heading('Payment rejected')).toBeVisible();
    expect(screen.getByRole('list', { name: 'What happened' })).toHaveTextContent(
      'No matching transfer',
    );
    expect(screen.queryByRole('link', { name: 'Edit' })).toBeNull();
  });

  it('downloads its receipt with a link asked for at that moment', async () => {
    const receipt = 'GET payments/7/receipt';
    const { user, sent } = open('/bills/payments/7', {
      'GET payments/7': answer({ ...WAITING, hasReceipt: true, receiptType: 'pdf' }),
      [receipt]: refused(404, 'not_found', 'We couldn’t find that.'),
    });
    const button = await screen.findByRole('button', { name: 'Download receipt' });
    expect(sent[receipt]).toBeUndefined();
    await user.click(button);

    expect(await screen.findByRole('alert')).toHaveTextContent('We couldn’t find that.');
    expect(sent[receipt]).toHaveLength(1);
  });

  it('shows the photo of its receipt, larger and close by', async () => {
    const { user } = open('/bills/payments/7', {
      'GET payments/7': answer({ ...WAITING, hasReceipt: true, receiptType: 'photo' }),
      'GET payments/7/receipt': answer({ url: 'https://files.test/receipt.jpg' }),
    });
    expect(await screen.findByRole('img', { name: 'Your receipt' })).toHaveAttribute(
      'src',
      'https://files.test/receipt.jpg',
    );
    expect(screen.getByRole('button', { name: 'Download receipt' })).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'See it larger' }));
    const large = within(screen.getByRole('dialog', { name: 'Your receipt' }));
    await user.click(large.getByRole('button', { name: 'Zoom in' }));
    expect(large.getByRole('button', { name: 'Zoom out' })).toBeVisible();
    await user.click(large.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('offers a PDF only as a download', async () => {
    open('/bills/payments/7', {
      'GET payments/7': answer({ ...WAITING, hasReceipt: true, receiptType: 'pdf' }),
    });

    expect(await screen.findByRole('button', { name: 'Download receipt' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'See it larger' })).toBeNull();
  });

  it('says why it was reversed', async () => {
    const reversed = { ...WAITING, status: 'approved', amountReceived: 150_000 };
    open('/bills/payments/7', {
      'GET payments/7': answer({ ...reversed, reversalReason: 'Bank transfer was returned' }),
    });

    expect(await heading('Payment reversed')).toBeVisible();
    expect(screen.getByRole('list', { name: 'What happened' })).toHaveTextContent(
      'Bank transfer was returned',
    );
    expect(screen.getAllByText('Reversed')).toHaveLength(2);
  });

  it('is edited from what it says now', async () => {
    const { user, sent, address } = open('/bills/payments/7');
    await user.click(await screen.findByRole('link', { name: 'Edit' }));

    const amount = await screen.findByLabelText('Amount paid');
    expect(amount).toHaveValue('1500.00');
    expect(sentDate('paidOn')).toBe('2026-12-11');
    expect(screen.getByLabelText('Reference number')).toHaveValue('1029 3847 5561');
    await user.clear(amount);
    await user.type(amount, '1400');
    await press(user, 'Save changes');

    expect(await heading('Sent for review')).toBeVisible();
    expect(address()).toBe('/bills/payments/7');
    expect(sent['PATCH payments/7']).toEqual([
      {
        amount: '1400',
        paidOn: '2026-12-11',
        method: 'gcash',
        referenceNumber: '1029 3847 5561',
        extraMoney: 'credit',
        version: '3',
      },
    ]);
  });

  it('keeps sending the version that was seen after someone else changed it', async () => {
    const { user, sent, replies } = open('/bills/payments/7/edit', {
      'PATCH payments/7': refused(409, 'payment_changed', 'This payment was changed.'),
    });
    await screen.findByLabelText('Amount paid');
    replies['GET payments/7'] = answer({ ...WAITING, version: 4 });

    await press(user, 'Save changes');
    expect(await screen.findByRole('alert')).toHaveTextContent('This payment was changed.');
    await press(user, 'Save changes');

    await waitFor(() => {
      expect(sent['PATCH payments/7']).toHaveLength(2);
    });
    expect(sent['PATCH payments/7']?.[1]).toMatchObject({ version: '3' });
  });

  it('has no form once it was reviewed', async () => {
    open('/bills/payments/7/edit', {
      'GET payments/7': answer({ ...WAITING, status: 'approved', amountReceived: 150_000 }),
    });

    expect(await screen.findByRole('alert')).toHaveTextContent('no longer waiting for review');
    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull();
  });
});

describe('the credit of a lot', () => {
  it('is asked back with one tap', async () => {
    const { user, sent, replies } = open('/bills', {
      [OWN]: answer({ ...BILLS, balance: 0, credit: 50_000 }),
      'POST lots/14/refund-request': done,
    });
    const ask = await screen.findByRole('button', { name: 'Ask for my credit back' });
    replies[OWN] = answer({ ...BILLS, balance: 0, credit: 50_000, refundRequested: true });
    await user.click(ask);

    expect(await screen.findByText(/You asked for your credit back/)).toBeVisible();
    expect(sent['POST lots/14/refund-request']).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Ask for my credit back' })).toBeNull();
  });

  it('is not offered when there is none', async () => {
    open('/bills');

    expect(await screen.findByRole('link', { name: 'Submit a payment' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Ask for my credit back' })).toBeNull();
  });

  it('shows what was sent back, without a way to undo it', async () => {
    const refund = {
      id: 3,
      amount: 50_000,
      currency: 'PHP',
      method: 'gcash',
      referenceNumber: 'GC-9',
      recordedAt: '2026-12-20T03:00:00.000Z',
      reversalReason: null,
    };
    open('/bills/payments', { [REFUNDS]: answer({ total: 1, items: [refund] }) });

    expect(await screen.findByRole('list', { name: 'Refunds' })).toHaveTextContent(
      'GCash₱500.00sent back Dec 20, 2026 · GC-9',
    );
    expect(screen.queryByRole('button', { name: /Reverse/ })).toBeNull();
  });
});

const question = () => screen.queryByRole('dialog', { name: 'Leave this payment?' });
const back = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('link', { name: 'Back to bills' }));
};
/** Whether the tab closes without a question. */
const closes = () => window.dispatchEvent(new Event('beforeunload', { cancelable: true }));

describe('leaving the form', () => {
  it('Nothing typed: leaves at once', async () => {
    const { user, address } = open('/bills/pay');
    await screen.findByLabelText('Amount paid');
    await back(user);
    await waitFor(() => {
      expect(address()).toBe('/bills');
    });
  });

  it('Something typed: asks first, and staying keeps it', async () => {
    const { user, address } = open('/bills/pay');
    await user.type(await screen.findByLabelText('Amount paid'), '1500');
    await back(user);
    expect(question()).toBeVisible();
    await press(user, 'Stay here');
    expect(question()).toBeNull();
    expect(address()).toBe('/bills/pay');
    expect(screen.getByLabelText('Amount paid')).toHaveValue('1500');

    await back(user);
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
    expect(question()).toBeNull();

    await back(user);
    await press(user, 'Leave');
    await waitFor(() => {
      expect(address()).toBe('/bills');
    });
  });

  it('Only a receipt, or only a day: asks too', async () => {
    const { user } = open('/bills/pay');
    await user.upload(await screen.findByLabelText('Add receipt photo'), photo());
    await back(user);
    expect(question()).toBeVisible();
    await press(user, 'Stay here');
    await press(user, 'Remove');
    await pickDate(user, 'Date paid', '2026-12-11');
    await back(user);
    expect(question()).toBeVisible();
  });

  it('Typed and taken out again: leaves at once', async () => {
    const { user, address } = open('/bills/pay');
    const amount = await screen.findByLabelText('Amount paid');
    await user.type(amount, '15');
    await user.clear(amount);
    await back(user);
    await waitFor(() => {
      expect(address()).toBe('/bills');
    });
  });

  it('Closing the tab: lets the browser ask, only when something was typed', async () => {
    const { user } = open('/bills/pay');
    const amount = await screen.findByLabelText('Amount paid');
    expect(closes()).toBe(true);
    await user.type(amount, '1500');
    expect(closes()).toBe(false);
  });
});
