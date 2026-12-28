import { Injectable } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import type { HoaData } from '../auth/hoa-scope.js';
import { billingBasics } from './dues-settings.service.js';
import { type Day, dayIn } from './hoa-calendar.js';
import { type LotMoney, moneyByLot, moneyOf, paidByCharge } from './ledger.js';
import { charges } from './payments.schema.js';

/** How a lot is doing with its bills (add-map design, Decision 7). */
export type DuesStatus = 'paid_up' | 'due' | 'partly_paid' | 'overdue' | 'no_bills';

export interface LotDues {
  readonly lotId: number;
  readonly status: DuesStatus;
}

/** What other modules may know of a lot's money. They check who is asking. */
@Injectable()
export class LotDuesService {
  /** The status of every lot of the HOA. */
  async statuses(data: HoaData, now = new Date()): Promise<LotDues[]> {
    const { timeZone } = await billingBasics(data);
    const money = moneyByLot(data);
    const billed = billsByLot(data, dayIn(timeZone, now));
    const rows = await data.tx
      .select({
        lotId: money.lotId,
        balance: money.balance,
        credit: money.credit,
        bills: sql`coalesce(${billed.bills}, 0)`.mapWith(Number),
        overdueUnpaid: sql`coalesce(${billed.overdueUnpaid}, 0)`.mapWith(Number),
        overduePartlyPaid: sql`coalesce(${billed.overduePartlyPaid}, 0)`.mapWith(Number),
      })
      .from(money)
      .leftJoin(billed, eq(billed.lotId, money.lotId));
    return rows.map((row) => ({ lotId: row.lotId, status: statusOf(row) }));
  }

  /** What one lot owes. Look the lot up first: for an unknown one this is nothing. */
  async moneyOf(data: HoaData, lotId: number): Promise<LotMoney & { readonly currency: string }> {
    const { currency } = await billingBasics(data);
    return { ...(await moneyOf(data, lotId)), currency };
  }
}

/** How many bills each lot has, and how many of them are overdue with nothing, or with a part, paid. */
function billsByLot(data: HoaData, today: Day) {
  const paid = paidByCharge(data);
  const paidOfBill = sql`coalesce(${paid.paid}, 0)`;
  const isOverdue = sql`${charges.dueOn} < ${today}`;
  return data.tx
    .select({
      lotId: charges.lotId,
      bills: sql<number>`count(*)`.as('bills'),
      overdueUnpaid: sql<number>`count(*) FILTER (WHERE ${isOverdue} AND ${paidOfBill} = 0)`.as(
        'overdue_unpaid',
      ),
      overduePartlyPaid:
        sql<number>`count(*) FILTER (WHERE ${isOverdue} AND ${paidOfBill} > 0 AND ${paidOfBill} < ${charges.amount})`.as(
          'overdue_partly_paid',
        ),
    })
    .from(charges)
    .leftJoin(paid, eq(paid.chargeId, charges.id))
    .where(data.owns(charges))
    .groupBy(charges.lotId)
    .as('bills_by_lot');
}

interface Counts extends LotMoney {
  readonly bills: number;
  readonly overdueUnpaid: number;
  readonly overduePartlyPaid: number;
}

function statusOf({
  balance,
  credit,
  bills,
  overdueUnpaid,
  overduePartlyPaid,
}: Counts): DuesStatus {
  // First, because money goes to the oldest bill. A lot that pays bit by bit
  // would otherwise be "overdue" as soon as its next bill is late too.
  if (overduePartlyPaid > 0) {
    return 'partly_paid';
  }
  if (overdueUnpaid > 0) {
    return 'overdue';
  }
  if (balance > 0) {
    return 'due';
  }
  return bills > 0 || credit > 0 ? 'paid_up' : 'no_bills';
}
