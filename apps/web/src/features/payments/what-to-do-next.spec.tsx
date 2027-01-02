import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { answer, openApp, signedIn, stubBackend } from '../../test/open-app.tsx';

const TO_PAY = {
  today: '2026-12-31',
  beingChecked: null,
  overdue: null,
  next: null,
  nextDues: null,
};
const DECEMBER = {
  amount: 150_000,
  bills: 1,
  dueOn: '2026-12-15',
  month: '2026-12-01',
  description: null,
};
const REPAIR = {
  amount: 50_000,
  bills: 1,
  dueOn: '2027-01-10',
  month: null,
  description: 'Gate repair share',
};

function openBills(toPay: object, more: object = {}) {
  stubBackend({
    'GET auth/me': signedIn,
    'GET bills/own?page=1&pageSize=50': answer({
      lot: { id: 14, name: 'Phase 2, Lot 14' },
      currency: 'PHP',
      balance: 0,
      credit: 0,
      refundRequested: false,
      total: 0,
      items: [],
      toPay: { ...TO_PAY, ...toPay },
      ...more,
    }),
  });
  openApp('/bills');
}

/** The what-to-do-next spec, "What to pay next". */
describe('what a member should pay', () => {
  it('is what is late first, and then what comes next', async () => {
    openBills({ overdue: DECEMBER, next: REPAIR });

    expect(await screen.findByText('₱1,500.00 is overdue')).toBeVisible();
    expect(screen.getByText('December dues, 16 days late')).toBeVisible();
    expect(screen.getByText('Then ₱500.00 by Jan 10')).toBeVisible();
  });

  it('counts the bills when more than one is late', async () => {
    openBills({ overdue: { ...DECEMBER, amount: 300_000, bills: 2, dueOn: '2026-12-30' } });

    expect(await screen.findByText('2 bills, the oldest 1 day late')).toBeVisible();
  });

  it.each([
    ['2027-01-10', 'Pay ₱500.00 by Jan 10', 'Gate repair share, due in 10 days'],
    ['2027-01-01', 'Pay ₱500.00 by Jan 1', 'Gate repair share, due tomorrow'],
    ['2026-12-31', 'Pay ₱500.00 by Dec 31', 'Gate repair share, due today'],
  ])('says by which day, for %s', async (dueOn, title, line) => {
    openBills({ next: { ...REPAIR, dueOn } });

    expect(await screen.findByText(title)).toBeVisible();
    expect(screen.getByText(line)).toBeVisible();
  });

  it('is not to be paid twice while a payment is checked', async () => {
    openBills({ beingChecked: { amount: 150_000, sentOn: '2026-12-30' }, next: REPAIR });

    expect(await screen.findByText('₱1,500.00 is being checked')).toBeVisible();
    expect(screen.getByText('Sent on Dec 30. No need to pay it again.')).toBeVisible();
    expect(screen.getByText('Then ₱500.00 by Jan 10')).toBeVisible();
  });

  it('still names what is late when the payment that is checked is too small', async () => {
    openBills({
      beingChecked: { amount: 100_000, sentOn: '2026-12-30' },
      overdue: { ...DECEMBER, amount: 50_000 },
    });

    expect(await screen.findByText('Another ₱500.00 is overdue')).toBeVisible();
  });

  it('is nothing when all is paid, and says when the next dues come', async () => {
    const nextDues = { month: '2027-01-01', amount: 150_000 };
    openBills({ nextDues }, { credit: 50_000 });

    expect(await screen.findByText('Nothing to pay now')).toBeVisible();
    expect(
      screen.getByText(
        'January dues of ₱1,500.00 come on Jan 1. Your credit of ₱500.00 is used first.',
      ),
    ).toBeVisible();
  });

  it('promises no credit that was asked back', async () => {
    const nextDues = { month: '2027-01-01', amount: 150_000 };
    openBills({ nextDues }, { credit: 50_000, refundRequested: true });

    expect(await screen.findByText('January dues of ₱1,500.00 come on Jan 1.')).toBeVisible();
  });

  it('is never "nothing" while there is a balance', async () => {
    openBills({}, { balance: 20_000 });

    expect(await screen.findByText('Pay ₱200.00')).toBeVisible();
    expect(screen.queryByText('Nothing to pay now')).not.toBeInTheDocument();
  });
});

const SENT = {
  id: 7,
  status: 'pending',
  amountClaimed: 300_000,
  amountReceived: null,
  currency: 'PHP',
  paidOn: '2026-12-02',
  method: 'gcash',
  referenceNumber: '30114 552',
  extraMoney: 'credit',
  hasReceipt: false,
  receiptType: null,
  rejectionReason: null,
  reversalReason: null,
  version: 1,
  timeZone: 'Asia/Manila',
  recordedByAdmin: false,
  submittedAt: '2026-12-02T01:40:00.000Z',
  reviewedAt: null,
  cancelledAt: null,
  reversedAt: null,
  usedFor: [],
};
const APPROVED = {
  ...SENT,
  status: 'approved',
  amountReceived: 300_000,
  reviewedAt: '2026-12-03T06:15:00.000Z',
};
const used = (billId: number, more: object) => ({
  billId,
  month: null,
  description: null,
  amount: 150_000,
  isPaid: true,
  usedAt: APPROVED.reviewedAt,
  ...more,
});

async function storyOf(payment: object) {
  stubBackend({ 'GET auth/me': signedIn, 'GET payments/7': answer(payment) });
  openApp('/bills/payments/7');
  const list = await screen.findByRole('list', { name: 'What happened' });
  return [...list.children].map((step) => step.textContent);
}

/** The what-to-do-next spec, "What happened to a payment". */
describe('what happened to a payment', () => {
  it('says when it was sent and what comes next', async () => {
    expect(await storyOf(SENT)).toEqual([
      'Sent With GCash Dec 2, 9:40 AM',
      'Being checked Your HOA Admin compares it with the HOA’s own records. We’ll email you when that’s done. ',
      'Used for your bills ',
    ]);
  });

  it('says what was received and which bills it paid', async () => {
    const steps = await storyOf({
      ...APPROVED,
      amountReceived: 250_000,
      usedFor: [
        used(1, { month: '2026-10-01' }),
        used(2, { description: 'Gate repair share', amount: 50_000, isPaid: false }),
      ],
    });

    expect(steps[1]).toBe('Approved ₱2,500.00 was received, not ₱3,000.00 Dec 3, 2:15 PM');
    const bills = within(screen.getByRole('list', { name: 'Bills it paid' }));
    expect(bills.getAllByRole('listitem').map((bill) => bill.textContent)).toEqual([
      'October dues ₱1,500.00 Paid in full · Dec 3',
      'Gate repair share ₱500.00 Paid in part · Dec 3',
      'Extra ₱500.00 Not used for a bill',
    ]);
  });

  it('says that it waits for a bill when nothing was owed', async () => {
    const steps = await storyOf(APPROVED);

    expect(steps[1]).toContain('All ₱3,000.00 was received');
    expect(steps[2]).toContain('Not used for a bill yet');
  });

  it('gives the reason when it was rejected', async () => {
    const steps = await storyOf({
      ...SENT,
      status: 'rejected',
      rejectionReason: 'Not in our records',
      reviewedAt: APPROVED.reviewedAt,
    });

    expect(steps[1]).toBe('Rejected Your HOA Admin said: Not in our records Dec 3, 2:15 PM');
    expect(steps[2]).toContain('Your balance did not change.');
  });

  it('keeps the approval when it was reversed later', async () => {
    const steps = await storyOf({
      ...APPROVED,
      reversalReason: 'Bank transfer was returned',
      reversedAt: '2026-12-05T02:00:00.000Z',
    });

    expect(steps).toHaveLength(4);
    expect(steps[1]).toContain('Approved');
    expect(steps[2]).toBe('Reversed Your HOA Admin said: Bank transfer was returned Dec 5, 10 AM');
  });

  it('ends when it was cancelled', async () => {
    const steps = await storyOf({
      ...SENT,
      status: 'cancelled',
      cancelledAt: '2026-12-02T02:05:00.000Z',
    });

    expect(steps[1]).toBe('Cancelled Your HOA Admin won’t review it. Dec 2, 10:05 AM');
  });

  it('says so when an admin put it in, which nobody had to approve', async () => {
    const steps = await storyOf({ ...APPROVED, recordedByAdmin: true, method: 'cash' });

    expect(steps[0]).toContain('Recorded by your HOA Admin In cash');
    expect(steps).toHaveLength(2);
  });
});
