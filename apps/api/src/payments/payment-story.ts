import { asc, eq, sql } from 'drizzle-orm';
import type { HoaData } from '../auth/hoa-scope.js';
import { billingBasics } from './dues-settings.service.js';
import type { Day } from './hoa-calendar.js';
import { paidByCharge } from './ledger.js';
import type { Centavos } from './money.js';
import { allocations, charges, payments, reversals } from './payments.schema.js';

/** What happened to a payment since it was sent, for the members of its lot (what-to-do-next spec). */
export interface PaymentStory {
  /** The times below are shown in the time zone of the HOA. */
  readonly timeZone: string;
  /** An admin put it in themselves, so no member sent it and nobody reviewed it. */
  readonly recordedByAdmin: boolean;
  /** When it was approved or rejected. Never who did it. */
  readonly reviewedAt: Date | null;
  readonly cancelledAt: Date | null;
  readonly reversedAt: Date | null;
  /** The bills its money went to. None when it was reversed. */
  readonly usedFor: readonly {
    readonly billId: number;
    readonly month: Day | null;
    readonly description: string | null;
    readonly amount: Centavos;
    /** The bill is fully paid now, by this payment or together with others. */
    readonly isPaid: boolean;
    readonly usedAt: Date;
  }[];
}

/** Check first that the caller may see the payment. */
export async function storyOf(data: HoaData, paymentId: number): Promise<PaymentStory> {
  const [row] = await data.tx
    .select({
      recordedByAdmin:
        sql`${payments.reviewedByAccountId} IS NOT DISTINCT FROM ${payments.submittedByAccountId}`.mapWith(
          Boolean,
        ),
      status: payments.status,
      reviewedAt: payments.reviewedAt,
      updatedAt: payments.updatedAt,
      reversedAt: reversals.createdAt,
    })
    .from(payments)
    .leftJoin(reversals, eq(reversals.paymentId, payments.id))
    .where(data.owns(payments, eq(payments.id, paymentId)));
  const reversedAt = row?.reversedAt ?? null;
  return {
    timeZone: (await billingBasics(data)).timeZone,
    recordedByAdmin: row?.recordedByAdmin ?? false,
    reviewedAt: row?.reviewedAt ?? null,
    // A cancelled payment never changes again.
    cancelledAt: row?.status === 'cancelled' ? row.updatedAt : null,
    reversedAt,
    usedFor: reversedAt === null ? await usedFor(data, paymentId) : [],
  };
}

function usedFor(data: HoaData, paymentId: number): Promise<PaymentStory['usedFor'][number][]> {
  const paid = paidByCharge(data);
  return data.tx
    .select({
      billId: charges.id,
      month: charges.month,
      description: charges.description,
      amount: allocations.amount,
      isPaid: sql`coalesce(${paid.paid}, 0) >= ${charges.amount}`.mapWith(Boolean),
      usedAt: allocations.createdAt,
    })
    .from(allocations)
    .innerJoin(charges, eq(charges.id, allocations.chargeId))
    .leftJoin(paid, eq(paid.chargeId, charges.id))
    .where(data.owns(allocations, eq(allocations.paymentId, paymentId)))
    .orderBy(asc(charges.dueOn), asc(allocations.id));
}
