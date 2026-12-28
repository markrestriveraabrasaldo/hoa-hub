import { randomUUID } from 'node:crypto';
import type { Transaction } from '../auth/hoa-scope.js';
import {
  allocations,
  charges,
  duesSettings,
  lotDuesOverrides,
  payments,
} from '../payments/payments.schema.js';
import type { SeedBilling } from './seed-data.js';

const DUE_DAY = 15;

/** The people and lots of one seeded HOA that its bills and payments point at. */
export interface SeededHoa {
  readonly hoaId: number;
  readonly adminId: number;
  readonly lotIdByName: ReadonlyMap<string, number>;
  readonly memberByName: ReadonlyMap<
    string,
    { readonly accountId: number; readonly lotId: number }
  >;
}

export interface BillingSummary {
  readonly charges: number;
  readonly payments: number;
}

/** Bills every lot for the last months, counted back from `now`, and adds a few payments. */
export async function seedBilling(
  tx: Transaction,
  { hoaId, adminId, lotIdByName, memberByName }: SeededHoa,
  billing: SeedBilling,
  now: Date,
): Promise<BillingSummary> {
  const { monthlyAmount, partialPaymentsAllowed, paymentDetails, customAmounts } = billing;
  await tx
    .insert(duesSettings)
    .values({ hoaId, monthlyAmount, partialPaymentsAllowed, paymentDetails, dueDay: DUE_DAY });

  const firstMonth = dayOfMonth(now, billing.billedMonths - 1, 1);
  const customByLot = new Map(
    customAmounts.map((custom) => [named(lotIdByName, custom.lot), custom.monthlyAmount]),
  );
  if (customByLot.size > 0) {
    await tx.insert(lotDuesOverrides).values(
      Array.from(customByLot, ([lotId, amount]) => ({
        hoaId,
        lotId,
        monthlyAmount: amount,
        startsOn: firstMonth,
      })),
    );
  }

  const bills = await tx
    .insert(charges)
    .values(
      Array.from({ length: billing.billedMonths }, (_, monthsAgo) =>
        Array.from(lotIdByName.values(), (lotId) => ({
          hoaId,
          lotId,
          kind: 'monthly_dues' as const,
          month: dayOfMonth(now, monthsAgo, 1),
          amount: customByLot.get(lotId) ?? monthlyAmount,
          dueOn: dayOfMonth(now, monthsAgo, DUE_DAY),
        })),
      ).flat(),
    )
    .returning({ id: charges.id, lotId: charges.lotId, month: charges.month });

  for (const { by, monthsAgo, amount, method, reference, status } of billing.payments) {
    const { accountId, lotId } = named(memberByName, by);
    const month = dayOfMonth(now, monthsAgo, 1);
    const bill = bills.find((one) => one.lotId === lotId && one.month === month);
    const [payment] = await tx
      .insert(payments)
      .values({
        hoaId,
        lotId,
        submittedByAccountId: accountId,
        amountClaimed: amount,
        // On the 1st, so it is never in the future.
        paidOn: month,
        method,
        referenceNumber: reference,
        submissionKey: randomUUID(),
        status,
        ...(status === 'approved'
          ? { amountReceived: amount, reviewedByAccountId: adminId, reviewedAt: now }
          : {}),
        ...(reference === 'CASH' ? { note: 'Paid at the HOA office.' } : {}),
      })
      .returning({ id: payments.id });
    if (payment === undefined || bill === undefined) {
      throw new Error(`Seed data has a payment by ${by} for a month without a bill.`);
    }
    if (status === 'approved') {
      await tx
        .insert(allocations)
        .values({ hoaId, paymentId: payment.id, chargeId: bill.id, amount });
    }
  }

  return { charges: bills.length, payments: billing.payments.length };
}

/** A day in the month that was `monthsAgo` months before `now`, as `2026-12-15`. In Manila, like the HOAs. */
function dayOfMonth(now: Date, monthsAgo: number, day: number): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(now);
  const [year = 0, month = 1] = today.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 - monthsAgo, day)).toISOString().slice(0, 10);
}

function named<T>(byName: ReadonlyMap<string, T>, name: string): T {
  const found = byName.get(name);
  if (found === undefined) {
    throw new Error(`Seed data names someone or a lot that the HOA does not have: ${name}`);
  }
  return found;
}
