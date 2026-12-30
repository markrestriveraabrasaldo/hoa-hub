import { screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import {
  answer,
  openApp,
  refused,
  signedInAsAdmin,
  signedInAsProductOwner,
  stubBackend,
} from '../../test/open-app.tsx';

const LIST = 'GET hoas/1/payments?page=1&pageSize=50';
const RECEIPT = 'GET hoas/1/payments/7/receipt';
const PAYMENT = {
  id: 7,
  lot: { id: 14, name: 'Lot 14' },
  submittedBy: null,
  status: 'pending',
  amountClaimed: 150_000,
  amountReceived: null,
  currency: 'PHP',
  paidOn: '2026-12-11',
  method: 'gcash',
  referenceNumber: 'GC-1',
  extraMoney: 'credit',
  hasReceipt: true,
  rejectionReason: null,
  reversalReason: null,
  version: 1,
};

it('shows a Product Owner the payments of an HOA, and opens a receipt only when asked', async () => {
  const { sent } = stubBackend({
    'GET auth/me': signedInAsProductOwner,
    'GET hoas/1': answer({ name: 'Greenfield Village' }),
    [LIST]: answer({ total: 1, items: [PAYMENT] }),
    [RECEIPT]: refused(404, 'not_found', 'We couldn’t find that.'),
  });
  const { user } = openApp('/hoas/1/support/payments');

  expect(await screen.findByRole('list', { name: 'Payments, latest first' })).toHaveTextContent(
    'Lot 14Former resident · GCash · paid Dec 11, 2026 · GC-1 ₱1,500.00Waiting',
  );
  expect(screen.getByText(/recorded in this HOA’s audit trail/)).toBeVisible();
  expect(screen.getByRole('link', { name: 'Members' })).toHaveAttribute('href', '/hoas/1/support');
  expect(screen.queryByRole('button', { name: /Approve|Reject|Reverse/ })).toBeNull();
  expect(sent[RECEIPT]).toBeUndefined();

  await user.click(
    screen.getByRole('button', { name: 'Download the receipt of ₱1,500.00 from Lot 14' }),
  );
  expect(await screen.findByRole('alert')).toHaveTextContent('We couldn’t find that.');
  // Each load is recorded, so nothing loads twice by itself.
  expect(sent[RECEIPT]).toHaveLength(1);
  expect(sent[LIST]).toHaveLength(1);
});

it('is not a page for an HOA Admin', async () => {
  const { sent } = stubBackend({ 'GET auth/me': signedInAsAdmin });
  openApp('/hoas/1/support/payments');

  await screen.findByRole('heading', { level: 1 });
  expect(sent[LIST]).toBeUndefined();
});
