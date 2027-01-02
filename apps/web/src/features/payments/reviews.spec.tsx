import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  answer,
  done,
  openApp,
  refused,
  signedIn,
  signedInAsAdmin,
  stubBackend,
} from '../../test/open-app.tsx';

const QUEUE = 'GET payment-reviews?page=1&pageSize=50';
const REVIEW = 'GET payment-reviews/7';
const REQUESTS = 'GET refund-requests?page=1&pageSize=50';
const REVERSE = 'POST payments/7/reverse';
const APPROVE = 'POST payments/7/approve';
const REJECT = 'POST payments/7/reject';
const PAYMENT = {
  id: 7,
  lot: { id: 14, name: 'Lot 14' },
  status: 'pending',
  amountClaimed: 150_000,
  amountReceived: null,
  currency: 'PHP',
  paidOn: '2026-12-11',
  method: 'gcash',
  referenceNumber: '1029 3847 5561',
  extraMoney: 'credit',
  hasReceipt: false,
  rejectionReason: null,
  reversalReason: null,
  version: 3,
  balance: 330_000,
  submittedBy: 'Ana Reyes',
  note: null,
  receiptType: null,
  possiblyReused: [],
};
const PHOTO = { ...PAYMENT, referenceNumber: null, hasReceipt: true, receiptType: 'photo' };

function open(address: string, replies: Parameters<typeof stubBackend>[0] = {}) {
  const backend = stubBackend({
    'GET auth/me': signedInAsAdmin,
    [QUEUE]: answer({ total: 1, items: [PAYMENT] }),
    [REVIEW]: answer(PAYMENT),
    [REQUESTS]: answer({ total: 0, items: [] }),
    'GET payment-reviews/7/receipt': answer({ url: 'https://files.hoa-hub.test/made-up' }),
    [APPROVE]: done,
    [REJECT]: done,
    ...replies,
  });
  return { ...backend, ...openApp(address) };
}
const press = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
  await user.click(await screen.findByRole('button', { name }));
};

describe('the payments to review', () => {
  it('open one payment beside the list', async () => {
    const { user, address, sent, replies } = open('/payments');

    const list = await screen.findByRole('list', { name: 'Payments to review' });
    expect(within(list).getByRole('listitem')).toHaveTextContent(
      'Lot 14GCash · paid Dec 11, 2026 ₱1,500.00',
    );
    await press(user, 'Review ₱1,500.00 from Lot 14');

    const drawer = within(screen.getByRole('region', { name: 'Payment' }));
    const by = await drawer.findByText('Submitted by');
    expect(by.parentElement).toHaveTextContent('Ana Reyes');
    expect(drawer.getByText('Lot owes now').parentElement).toHaveTextContent('₱3,300.00');
    expect(address()).toBe('/payments');

    // The next one can be decided from the same page.
    replies[QUEUE] = answer({ total: 0, items: [] });
    replies[REVIEW] = answer({ ...PAYMENT, status: 'approved', amountReceived: 150_000 });
    await press(user, 'Approve');
    expect(await drawer.findByText('Approved')).toBeVisible();
    expect(await screen.findByText('No payments are waiting.')).toBeVisible();
    expect(sent[APPROVE]).toHaveLength(1);
  });

  it('can be empty', async () => {
    open('/payments', { [QUEUE]: answer({ total: 0, items: [] }) });

    expect(await screen.findByText('No payments are waiting.')).toBeVisible();
  });

  it('are not for members', async () => {
    const { address } = open('/payments', { 'GET auth/me': signedIn });

    await waitFor(() => {
      expect(address()).not.toBe('/payments');
    });
  });
});

const largeReceipt = () => screen.getByRole('img', { name: 'Receipt from the member, large' });

describe('deciding on a payment', () => {
  it('gives a payment approved earlier its small stamp', async () => {
    open('/payments/7', { [REVIEW]: answer({ ...PAYMENT, status: 'approved' }) });

    expect(await screen.findByText('Status')).toBeVisible();
    expect(screen.getByText('Approved')).toBeVisible();
  });

  it('approves with the amount that was received', async () => {
    const { user, sent, replies } = open('/payments/7');
    const amount = await screen.findByLabelText('Amount received');
    expect(amount).toHaveValue('1500.00');
    expect(screen.queryByLabelText('Reference number')).toBeNull();
    await user.clear(amount);
    await user.type(amount, '1000');
    replies[REVIEW] = answer({ ...PAYMENT, status: 'approved', amountReceived: 100_000 });
    await press(user, 'Approve');

    // The stamp that just came down stands in for the line with the status.
    expect(await screen.findByText('Approved')).toBeVisible();
    expect(screen.queryByText('Status')).toBeNull();
    expect(screen.getByText('₱1,000.00')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
    expect(sent[APPROVE]).toEqual([
      { version: 3, amountReceived: '1000', referenceNumber: '', note: '' },
    ]);
  });

  it('shows the photo and asks for its reference number', async () => {
    const { user, sent } = open('/payments/7', {
      [REVIEW]: answer(PHOTO),
      [APPROVE]: refused(400, 'invalid_input', 'Check the form.', [
        { field: 'referenceNumber', message: 'Type the reference number.' },
      ]),
    });

    expect(await screen.findByRole('img', { name: 'Receipt from the member' })).toHaveAttribute(
      'src',
      'https://files.hoa-hub.test/made-up',
    );
    await press(user, 'Approve');
    await waitFor(() => {
      expect(screen.getByLabelText('Reference number')).toBeInvalid();
    });
    await user.type(screen.getByLabelText('Reference number'), 'CASH');
    await user.type(screen.getByLabelText('Note'), 'Paid at the office');
    await press(user, 'Approve');

    await waitFor(() => {
      expect(sent[APPROVE]?.[1]).toMatchObject({
        referenceNumber: 'CASH',
        note: 'Paid at the office',
      });
    });
  });

  it('Receipt larger: shows it over what the member typed, and zooms in', async () => {
    const { user } = open('/payments/7', { [REVIEW]: answer(PHOTO) });
    await user.click(await screen.findByRole('button', { name: 'See it larger' }));
    const large = within(screen.getByRole('dialog', { name: /^Receipt from / }));
    expect(large.getByText('Amount').nextSibling).toHaveTextContent('₱1,500.00');
    expect(large.getByText('Date paid')).toBeVisible();
    expect(large.getByText('Reference').nextSibling).toHaveTextContent('None');

    await user.click(large.getByRole('button', { name: 'Zoom in' }));
    await user.click(large.getByRole('button', { name: 'Zoom out' }));
    expect(large.getByRole('button', { name: 'Zoom in' })).toBeVisible();
    await user.click(large.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Receipt link that ended: asks for a new one, and only once', async () => {
    const { user, sent } = open('/payments/7', { [REVIEW]: answer(PHOTO) });
    await user.click(await screen.findByRole('button', { name: 'See it larger' }));
    const asked = sent['GET payment-reviews/7/receipt']?.length ?? 0;
    fireEvent.error(largeReceipt());
    fireEvent.error(largeReceipt());
    await waitFor(() => {
      expect(sent['GET payment-reviews/7/receipt']).toHaveLength(asked + 1);
    });
  });

  it('offers a PDF as a download', async () => {
    open('/payments/7', { [REVIEW]: answer({ ...PHOTO, receiptType: 'pdf' }) });

    expect(await screen.findByRole('button', { name: 'Download PDF' })).toBeVisible();
    expect(screen.queryByRole('img', { name: 'Receipt from the member' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'See it larger' })).toBeNull();
  });

  it('rejects with a reason', async () => {
    const { user, sent } = open('/payments/7');
    await press(user, 'Reject');
    await press(user, 'Go back');
    await press(user, 'Reject');
    await user.type(screen.getByLabelText('Reason'), 'No matching transfer');
    await press(user, 'Reject payment');

    await waitFor(() => {
      expect(sent[REJECT]).toEqual([{ version: 3, reason: 'No matching transfer' }]);
    });
  });

  it('says so when another admin was first', async () => {
    const { user } = open('/payments/7', {
      [APPROVE]: refused(409, 'already_reviewed', 'This payment was already handled.'),
    });
    await press(user, 'Approve');

    expect(await screen.findByRole('alert')).toHaveTextContent('already handled');
  });

  it('warns about a receipt that was used before, with a link to that payment', async () => {
    const earlier = { paymentId: 3, lot: { id: 22, name: 'Lot 22' }, paidOn: '2026-10-03' };
    open('/payments/7', {
      [REVIEW]: answer({
        ...PHOTO,
        possiblyReused: [
          { ...earlier, identical: true },
          { ...earlier, paymentId: 2, identical: false },
        ],
      }),
    });

    const [same, alike] = await screen.findAllByRole('alert');
    expect(same).toHaveTextContent(
      'This is the same receipt as one used for a payment of Oct 3, 2026 from Lot 22.',
    );
    expect(alike).toHaveTextContent('This receipt looks like one used');
    expect(screen.getAllByRole('link', { name: 'See that payment' })[0]).toHaveAttribute(
      'href',
      '/payments/3',
    );
  });
});

describe('an approved payment', () => {
  const APPROVED = { ...PAYMENT, status: 'approved', amountReceived: 150_000 };
  const REVERSED = { ...APPROVED, reversalReason: 'It was for Lot 15' };
  const LOTS = 'GET lot-balances?page=1&pageSize=50&search=';

  it('is reversed with a reason', async () => {
    const { user, sent, replies } = open('/payments/7', {
      [REVIEW]: answer(APPROVED),
      [REVERSE]: done,
      [LOTS]: answer({ total: 0, items: [] }),
    });
    await press(user, 'Reverse');
    await user.type(screen.getByLabelText('Reason'), 'It was for Lot 15');
    replies[REVIEW] = answer(REVERSED);
    await press(user, 'Reverse payment');

    expect(await screen.findByText('Reversed')).toBeVisible();
    expect(sent[REVERSE]).toEqual([{ reason: 'It was for Lot 15' }]);
    expect(screen.queryByRole('button', { name: 'Reverse' })).toBeNull();
  });

  it('is recorded again for the right lot once it is reversed', async () => {
    const lot = {
      currency: 'PHP',
      balance: 0,
      credit: 0,
      overdue: 0,
      overdueSince: null,
      nextDueOn: null,
    };
    const { user, sent, address } = open('/payments/7', {
      [REVIEW]: answer(REVERSED),
      [LOTS]: answer({
        total: 2,
        items: [
          { ...lot, id: 14, name: 'Lot 14' },
          { ...lot, id: 15, name: 'Lot 15' },
        ],
      }),
      'POST lots/15/recorded-payments': answer({ id: 8 }),
      'GET payment-reviews/8': answer({ ...APPROVED, id: 8, lot: { id: 15, name: 'Lot 15' } }),
    });
    await user.click(await screen.findByRole('radio', { name: 'Lot 15' }));
    expect(screen.queryByRole('radio', { name: 'Lot 14' })).toBeNull();
    await press(user, 'Record for this lot');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Payment from Lot 15' }),
    ).toBeVisible();
    expect(address()).toBe('/payments/8');
    expect(sent['POST lots/15/recorded-payments']).toEqual([
      expect.objectContaining({ amount: '1500.00', paidOn: '2026-12-11', replacesPaymentId: 7 }),
    ]);
  });
});

it('lists the members who want their credit back', async () => {
  const request = { id: 2, lot: { id: 14, name: 'Lot 14' }, credit: 50_000, currency: 'PHP' };
  open('/payments', { [REQUESTS]: answer({ total: 1, items: [request] }) });

  expect(await screen.findByRole('list', { name: 'Refund requests' })).toHaveTextContent(
    'Lot 14₱500.00',
  );
  expect(screen.getByRole('link', { name: 'Record a refund for Lot 14' })).toHaveAttribute(
    'href',
    '/dues/lots/14',
  );
});

describe('the report', () => {
  const REPORT = 'GET payment-report';

  it('is saved as a file', async () => {
    const save = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockReturnValue();
    vi.stubGlobal(
      'URL',
      Object.assign(URL, {
        createObjectURL: () => 'blob:made-up',
        revokeObjectURL: vi.fn<() => void>(),
      }),
    );
    const { user, sent } = open('/payments', { [REPORT]: () => new Response('Date paid,Lot') });
    await press(user, 'Download CSV');

    await waitFor(() => {
      expect(save).toHaveBeenCalledOnce();
    });
    expect(save.mock.contexts[0]).toMatchObject({ download: 'payments.csv', href: 'blob:made-up' });
    expect(sent[REPORT]).toHaveLength(1);
    save.mockRestore();
  });

  it('says when it could not be made', async () => {
    const { user } = open('/payments');
    await press(user, 'Download CSV');

    expect(await screen.findByRole('alert')).toHaveTextContent('No connection.');
  });
});
