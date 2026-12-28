import { randomUUID } from 'node:crypto';
import type { Transaction } from '../src/auth/hoa-scope.js';
import { charges, payments, refunds, reversals } from '../src/payments/payments.schema.js';

/** Where a ledger row belongs, and who did it. */
export interface LedgerOf {
  readonly hoaId: number;
  readonly lotId: number;
  readonly accountId: number;
}

type NewCharge = typeof charges.$inferInsert;
type NewPayment = typeof payments.$inferInsert;

function idOf(rows: readonly { readonly id: number }[]): number {
  const [row] = rows;
  if (row === undefined) {
    throw new Error('The database did not return the new row.');
  }
  return row.id;
}

/** A one-off charge, due on this day. */
export async function addCharge(
  tx: Transaction,
  { hoaId, lotId }: Pick<LedgerOf, 'hoaId' | 'lotId'>,
  { amount, dueOn, ...more }: Pick<NewCharge, 'amount' | 'dueOn'> & Partial<NewCharge>,
): Promise<number> {
  const values = { kind: 'one_off' as const, description: 'Road repair', ...more };
  return idOf(
    await tx
      .insert(charges)
      .values({ hoaId, lotId, amount, dueOn, ...values })
      .returning({ id: charges.id }),
  );
}

/** A payment an admin approved in full. It is not applied to any charge yet. */
export async function addApprovedPayment(
  tx: Transaction,
  { hoaId, lotId, accountId }: LedgerOf,
  amount: number,
  more: Partial<NewPayment> = {},
): Promise<number> {
  return idOf(
    await tx
      .insert(payments)
      .values({
        hoaId,
        lotId,
        submittedByAccountId: accountId,
        status: 'approved',
        amountClaimed: amount,
        amountReceived: amount,
        paidOn: '2026-12-01',
        method: 'gcash',
        referenceNumber: `SAMPLE-${randomUUID()}`,
        submissionKey: randomUUID(),
        reviewedByAccountId: accountId,
        reviewedAt: new Date(),
        ...more,
      })
      .returning({ id: payments.id }),
  );
}

export async function addRefund(
  tx: Transaction,
  { hoaId, lotId, accountId }: LedgerOf,
  amount: number,
): Promise<number> {
  return idOf(
    await tx
      .insert(refunds)
      .values({
        hoaId,
        lotId,
        amount,
        method: 'gcash',
        referenceNumber: 'SAMPLE-REFUND',
        recordedByAccountId: accountId,
      })
      .returning({ id: refunds.id }),
  );
}

export async function reverse(
  tx: Transaction,
  { hoaId, accountId }: Pick<LedgerOf, 'hoaId' | 'accountId'>,
  what: { readonly paymentId: number } | { readonly refundId: number },
): Promise<void> {
  await tx.insert(reversals).values({
    hoaId,
    reason: 'Bank transfer was returned',
    reversedByAccountId: accountId,
    ...what,
  });
}
