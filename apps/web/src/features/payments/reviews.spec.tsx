import { screen, waitFor, within } from '@testing-library/react';
import type { userEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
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
  it('lead from the list to one payment', async () => {
    const { user, address } = open('/payments');

    const list = await screen.findByRole('list', { name: 'Payments to review' });
    expect(within(list).getByRole('listitem')).toHaveTextContent(
      'Lot 14₱1,500.00GCash · paid Dec 11, 2026Review',
    );
    await user.click(screen.getByRole('link', { name: 'Review ₱1,500.00 from Lot 14' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Payment from Lot 14' }),
    ).toBeVisible();
    expect(address()).toBe('/payments/7');
    expect(screen.getByText('Submitted by').parentElement).toHaveTextContent('Ana Reyes');
    expect(screen.getByText('Lot owes now').parentElement).toHaveTextContent('₱3,300.00');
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

describe('deciding on a payment', () => {
  it('approves with the amount that was received', async () => {
    const { user, sent, replies } = open('/payments/7');
    const amount = await screen.findByLabelText('Amount received');
    expect(amount).toHaveValue('1500.00');
    expect(screen.queryByLabelText('Reference number')).toBeNull();
    await user.clear(amount);
    await user.type(amount, '1000');
    replies[REVIEW] = answer({ ...PAYMENT, status: 'approved', amountReceived: 100_000 });
    await press(user, 'Approve');

    expect(await screen.findByText('Approved')).toBeVisible();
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

  it('offers a PDF as a download', async () => {
    open('/payments/7', { [REVIEW]: answer({ ...PHOTO, receiptType: 'pdf' }) });

    expect(await screen.findByRole('button', { name: 'Download PDF' })).toBeVisible();
    expect(screen.queryByRole('img', { name: 'Receipt from the member' })).toBeNull();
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
