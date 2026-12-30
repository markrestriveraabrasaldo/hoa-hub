import { and, asc, eq, gt, inArray, isNull, notExists, type SQL, sql } from 'drizzle-orm';
import { lots } from '../auth/auth.schema.js';
import type { HoaData } from '../auth/hoa-scope.js';
import { planAllocations } from './allocation-plan.js';
import type { Day } from './hoa-calendar.js';
import type { Centavos } from './money.js';
import {
  allocations,
  charges,
  payments,
  refundRequests,
  refunds,
  reversals,
} from './payments.schema.js';

/**
 * What lots owe, worked out from the ledger rows every time and never stored
 * (design Decision 1). An approved payment or a refund that has a reversal
 * counts for nothing.
 */

export interface LotMoney {
  /** Charges that are not paid yet. */
  readonly balance: Centavos;
  /** Money received that no charge has used, minus refunds. */
  readonly credit: Centavos;
}

const total = (column: SQL | typeof allocations.amount): SQL<number> =>
  sql`coalesce(sum(${column}), 0)`.mapWith(Number);

function paymentCounts(
  data: HoaData,
  paymentId: typeof payments.id | typeof allocations.paymentId,
) {
  return notExists(
    data.tx
      .select({ id: reversals.id })
      .from(reversals)
      .where(data.owns(reversals, eq(reversals.paymentId, paymentId))),
  );
}

/** How much of each charge is paid. A charge with nothing paid has no row. */
export function paidByCharge(data: HoaData) {
  return data.tx
    .select({ chargeId: allocations.chargeId, paid: total(allocations.amount).as('paid') })
    .from(allocations)
    .where(data.owns(allocations, paymentCounts(data, allocations.paymentId)))
    .groupBy(allocations.chargeId)
    .as('paid_by_charge');
}

/** Each lot's balance and credit, to join to `lots`. Every lot of the HOA has a row. */
export function moneyByLot(data: HoaData) {
  const { tx } = data;
  const paid = paidByCharge(data);
  const billed = tx
    .select({
      lotId: charges.lotId,
      billed: total(sql`${charges.amount}`).as('billed'),
      used: total(sql`${paid.paid}`).as('used'),
    })
    .from(charges)
    .leftJoin(paid, eq(paid.chargeId, charges.id))
    .where(data.owns(charges))
    .groupBy(charges.lotId)
    .as('billed');
  const received = tx
    .select({
      lotId: payments.lotId,
      received: total(sql`${payments.amountReceived}`).as('received'),
    })
    .from(payments)
    .where(data.owns(payments, eq(payments.status, 'approved'), paymentCounts(data, payments.id)))
    .groupBy(payments.lotId)
    .as('received');
  const refunded = refundedByLot(data);
  const unspent = sql`coalesce(${received.received}, 0) - coalesce(${billed.used}, 0) - coalesce(${refunded.refunded}, 0)`;
  return tx
    .select({
      lotId: sql<number>`${lots.id}`.mapWith(Number).as('money_lot_id'),
      // Credit that was refunded and then turned out never to have been received is owed too.
      balance:
        sql`coalesce(${billed.billed}, 0) - coalesce(${billed.used}, 0) + greatest(-(${unspent}), 0)`
          .mapWith(Number)
          .as('balance'),
      credit: sql`greatest(${unspent}, 0)`.mapWith(Number).as('credit'),
    })
    .from(lots)
    .leftJoin(billed, eq(billed.lotId, lots.id))
    .leftJoin(received, eq(received.lotId, lots.id))
    .leftJoin(refunded, eq(refunded.lotId, lots.id))
    .where(data.owns(lots))
    .as('money_by_lot');
}

/** What each lot owes on its bills, late or not. A lot with every bill paid has no row. */
export function unpaidByLot(data: HoaData, today: Day) {
  const paid = paidByCharge(data);
  const unpaid = sql`${charges.amount} - coalesce(${paid.paid}, 0)`;
  const isLate = sql`${charges.dueOn} < ${today}`;
  return data.tx
    .select({
      lotId: charges.lotId,
      overdue: sql`coalesce(sum(${unpaid}) FILTER (WHERE ${isLate}), 0)`
        .mapWith(Number)
        .as('overdue'),
      /** When the oldest late bill was due. */
      overdueSince: sql<Day | null>`(min(${charges.dueOn}) FILTER (WHERE ${isLate}))::text`.as(
        'overdue_since',
      ),
      /** When the first bill that is not late is due. */
      nextDueOn: sql<Day | null>`(min(${charges.dueOn}) FILTER (WHERE NOT ${isLate}))::text`.as(
        'next_due_on',
      ),
    })
    .from(charges)
    .leftJoin(paid, eq(paid.chargeId, charges.id))
    .where(data.owns(charges, gt(unpaid, 0)))
    .groupBy(charges.lotId)
    .as('unpaid_by_lot');
}

function refundedByLot(data: HoaData) {
  return data.tx
    .select({ lotId: refunds.lotId, refunded: total(sql`${refunds.amount}`).as('refunded') })
    .from(refunds)
    .where(
      data.owns(
        refunds,
        notExists(
          data.tx
            .select({ id: reversals.id })
            .from(reversals)
            .where(data.owns(reversals, eq(reversals.refundId, refunds.id))),
        ),
      ),
    )
    .groupBy(refunds.lotId)
    .as('refunded');
}

export async function moneyOf(data: HoaData, lotId: number): Promise<LotMoney> {
  const money = moneyByLot(data);
  const [row] = await data.tx
    .select({ balance: money.balance, credit: money.credit })
    .from(money)
    .where(eq(money.lotId, lotId));
  return row ?? { balance: 0, credit: 0 };
}

/**
 * Locks these lots, or every lot of the HOA, until the transaction ends, and
 * always in the same order. Adding a charge or a payment already holds a light
 * lock on its lot. `no key update` goes together with that one, where `update`
 * would make two of them wait for each other.
 */
export async function lockLots(data: HoaData, only?: readonly number[]): Promise<void> {
  await data.tx
    .select({ id: lots.id })
    .from(lots)
    .where(data.owns(lots, only === undefined ? undefined : inArray(lots.id, [...only])))
    .orderBy(asc(lots.id))
    .for('no key update');
}

/**
 * Uses the credit of these lots, or of every lot of the HOA, for their unpaid
 * charges, oldest due date first. Call it in the transaction that adds a
 * charge or approves a payment. The lots stay locked until it ends, so the
 * same money is never used twice. Call it after a reversal too: other money of
 * the lot may pay what is owed again.
 */
export async function applyCredit(data: HoaData, only?: readonly number[]): Promise<void> {
  if (only?.length === 0) {
    return;
  }
  // Locked before the money is counted.
  await lockLots(data, only);
  await payOldestCharges(data, only);
  await closeSpentRequests(data, only);
}

/** Someone asked for credit back that is gone now. New credit later is not what they asked about. */
async function closeSpentRequests(data: HoaData, only?: readonly number[]): Promise<void> {
  const money = moneyByLot(data);
  await data.tx
    .update(refundRequests)
    .set({ closedAt: sql`now()` })
    .where(
      data.owns(
        refundRequests,
        isNull(refundRequests.closedAt),
        only === undefined ? undefined : inArray(refundRequests.lotId, [...only]),
        inArray(
          refundRequests.lotId,
          data.tx.select({ lotId: money.lotId }).from(money).where(eq(money.credit, 0)),
        ),
      ),
    );
}

async function payOldestCharges(data: HoaData, only?: readonly number[]): Promise<void> {
  const { tx, hoaId } = data;
  const money = moneyByLot(data);
  const withCredit = await tx
    .select({ lotId: money.lotId })
    .from(money)
    .where(
      and(
        gt(money.credit, 0),
        gt(money.balance, 0),
        only === undefined ? undefined : inArray(money.lotId, [...only]),
      ),
    );
  const lotIds = withCredit.map(({ lotId }) => lotId);
  if (lotIds.length === 0) {
    return;
  }

  const paid = paidByCharge(data);
  const unpaid = sql`${charges.amount} - coalesce(${paid.paid}, 0)`.mapWith(Number);
  const owed = await tx
    .select({ id: charges.id, lotId: charges.lotId, unpaid })
    .from(charges)
    .leftJoin(paid, eq(paid.chargeId, charges.id))
    .where(data.owns(charges, inArray(charges.lotId, lotIds), gt(unpaid, 0)))
    .orderBy(asc(charges.dueOn), asc(charges.id));

  const usedByPayment = tx
    .select({ paymentId: allocations.paymentId, used: total(allocations.amount).as('used') })
    .from(allocations)
    .where(data.owns(allocations))
    .groupBy(allocations.paymentId)
    .as('used_by_payment');
  const unused = sql`${payments.amountReceived} - coalesce(${usedByPayment.used}, 0)`.mapWith(
    Number,
  );
  const received = await tx
    .select({ id: payments.id, lotId: payments.lotId, unused })
    .from(payments)
    .leftJoin(usedByPayment, eq(usedByPayment.paymentId, payments.id))
    .where(
      data.owns(
        payments,
        eq(payments.status, 'approved'),
        inArray(payments.lotId, lotIds),
        paymentCounts(data, payments.id),
        gt(unused, 0),
      ),
    )
    .orderBy(asc(payments.reviewedAt), asc(payments.id));

  const refunded = refundedByLot(data);
  const refundRows = await tx.select().from(refunded).where(inArray(refunded.lotId, lotIds));
  const refundOf = new Map(refundRows.map((row) => [row.lotId, row.refunded]));

  const owedByLot = groupByLot(owed);
  const receivedByLot = groupByLot(received);
  const plan = lotIds.flatMap((lotId) =>
    planAllocations(
      receivedByLot.get(lotId) ?? [],
      refundOf.get(lotId) ?? 0,
      owedByLot.get(lotId) ?? [],
    ),
  );
  if (plan.length > 0) {
    await tx.insert(allocations).values(plan.map((one) => ({ hoaId, ...one })));
  }
}

function groupByLot<T extends { readonly lotId: number }>(rows: readonly T[]): Map<number, T[]> {
  const byLot = new Map<number, T[]>();
  for (const row of rows) {
    byLot.set(row.lotId, [...(byLot.get(row.lotId) ?? []), row]);
  }
  return byLot;
}
