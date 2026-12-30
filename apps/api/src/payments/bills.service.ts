import { Injectable } from '@nestjs/common';
import { asc, count, desc, eq, gt, type SQL, sql } from 'drizzle-orm';
import type { Page } from '../auth/auth-input.js';
import { lots } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import { type HoaData, HoaScope } from '../auth/hoa-scope.js';
import { type LotSearch, type LotView, nameContains } from '../auth/lots.service.js';
import { ForbiddenError, NotFoundError } from '../errors/app-errors.js';
import { billingBasics } from './dues-settings.service.js';
import { type Day, dayIn } from './hoa-calendar.js';
import { type LotMoney, moneyByLot, moneyOf, paidByCharge, unpaidByLot } from './ledger.js';
import type { Centavos } from './money.js';
import { isRefundRequested } from './refunds.service.js';
import { type ChargeKind, charges } from './payments.schema.js';
import { type ToPay, toPayOf } from './to-pay.js';

export interface BillView {
  readonly id: number;
  readonly kind: ChargeKind;
  /** The month of monthly dues, as its 1st. */
  readonly month: Day | null;
  /** What a one-off charge is for. */
  readonly description: string | null;
  readonly amount: Centavos;
  readonly paid: Centavos;
  readonly dueOn: Day;
  /** The due date has passed and it is not fully paid. */
  readonly overdue: boolean;
}

/** A lot's statement: what it owes, its credit, and one page of its bills, latest due date first. */
export interface LotBills extends LotMoney, Page<BillView> {
  /** A member asked for the credit back, and no refund is recorded yet. */
  readonly refundRequested: boolean;
  readonly lot: LotView;
  readonly currency: string;
}

/** The same for a member's own lot, with what to do about it. */
export interface OwnBills extends LotBills {
  readonly toPay: ToPay;
}

export interface LotMoneyView extends LotView, LotMoney {
  readonly currency: string;
  /** The part of the balance that is late. */
  readonly overdue: Centavos;
  /** When the oldest late bill was due. */
  readonly overdueSince: Day | null;
  /** When the first bill that is not late is due. */
  readonly nextDueOn: Day | null;
}

/** Only the lots with something late, or with something they do not have to pay yet. */
export const OWES = ['overdue', 'not_due'] as const;

export interface BalanceSearch extends LotSearch {
  readonly owes?: (typeof OWES)[number] | undefined;
}

/** What all lots owe together. A lot that owes both is in both. */
export interface LotTotals {
  readonly currency: string;
  /** How many lots the HOA has. */
  readonly lots: number;
  readonly overdue: { readonly amount: Centavos; readonly lots: number };
  readonly notDue: { readonly amount: Centavos; readonly lots: number };
}

/** What each lot owes (billing spec, "Lot balance and credit" and "Overdue bills"). */
@Injectable()
export class BillsService {
  constructor(private readonly scope: HoaScope) {}

  /** The bills of the caller's own lot. */
  async ofOwnLot(
    caller: Caller,
    page: { page: number; pageSize: number },
    now = new Date(),
  ): Promise<OwnBills> {
    const lotId = caller.membership?.lotId;
    if (typeof lotId !== 'number') {
      throw new ForbiddenError();
    }
    return this.scope.runFor(caller, async (data) => {
      const { timeZone } = await billingBasics(data);
      return {
        ...(await billsOf(data, lotId, page, now)),
        toPay: await toPayOf(data, caller, lotId, { timeZone, now }),
      };
    });
  }

  /** An admin sees any lot of their HOA. For a member, every lot but their own does not exist. */
  async ofLot(
    caller: Caller,
    lotId: number,
    page: { page: number; pageSize: number },
    now = new Date(),
  ): Promise<LotBills> {
    const { membership } = caller;
    if (membership?.role !== 'hoa_admin' && membership?.lotId !== lotId) {
      throw new NotFoundError();
    }
    return this.scope.runFor(caller, (data) => billsOf(data, lotId, page, now));
  }

  /** Every lot of the HOA with its balance and credit, for its admins. */
  balances(
    caller: Caller,
    { search, page, pageSize, owes }: BalanceSearch,
    now = new Date(),
  ): Promise<Page<LotMoneyView>> {
    return this.scope.runFor(caller, async (data) => {
      const { currency, timeZone } = await billingBasics(data);
      const money = moneyByLot(data);
      const unpaid = unpaidByLot(data, dayIn(timeZone, now));
      const overdue = sql`coalesce(${unpaid.overdue}, 0)`.mapWith(Number);
      const matching = data.owns(
        lots,
        nameContains(search),
        owes === 'overdue' ? gt(overdue, 0) : undefined,
        owes === 'not_due' ? gt(money.balance, overdue) : undefined,
      );
      const byName = [sql`${lots.name} COLLATE natural_order`, lots.id];
      const rows = await data.tx
        .select({
          id: lots.id,
          name: lots.name,
          balance: money.balance,
          credit: money.credit,
          overdue,
          overdueSince: unpaid.overdueSince,
          nextDueOn: unpaid.nextDueOn,
        })
        .from(lots)
        .innerJoin(money, eq(money.lotId, lots.id))
        .leftJoin(unpaid, eq(unpaid.lotId, lots.id))
        .where(matching)
        .orderBy(
          ...(owes === 'overdue' ? [asc(unpaid.overdueSince)] : []),
          ...(owes === 'not_due' ? [asc(unpaid.nextDueOn)] : []),
          ...byName,
        )
        .limit(pageSize)
        .offset((page - 1) * pageSize);
      const [found] = await data.tx
        .select({ total: count() })
        .from(lots)
        .innerJoin(money, eq(money.lotId, lots.id))
        .leftJoin(unpaid, eq(unpaid.lotId, lots.id))
        .where(matching);
      return { items: rows.map((row) => ({ ...row, currency })), total: found?.total ?? 0 };
    });
  }

  /** What all lots owe together, for the admins of the HOA. */
  totals(caller: Caller, now = new Date()): Promise<LotTotals> {
    return this.scope.runFor(caller, async (data) => {
      const { currency, timeZone } = await billingBasics(data);
      const money = moneyByLot(data);
      const unpaid = unpaidByLot(data, dayIn(timeZone, now));
      const overdue = sql`coalesce(${unpaid.overdue}, 0)`;
      const notDue = sql`${money.balance} - ${overdue}`;
      const [all] = await data.tx
        .select({
          lots: count(),
          overdue: owedTogether(overdue),
          notDue: owedTogether(notDue),
        })
        .from(money)
        .leftJoin(unpaid, eq(unpaid.lotId, money.lotId));
      if (all === undefined) {
        throw new Error('The database did not add up the lots.');
      }
      return { currency, ...all };
    });
  }
}

/** What the lots that owe some of it owe together, and how many they are. */
function owedTogether(amount: SQL) {
  const owes = sql`FILTER (WHERE ${amount} > 0)`;
  return {
    amount: sql`coalesce(sum(${amount}) ${owes}, 0)`.mapWith(Number),
    lots: sql`count(*) ${owes}`.mapWith(Number),
  };
}

async function billsOf(
  data: HoaData,
  lotId: number,
  { page, pageSize }: { page: number; pageSize: number },
  now: Date,
): Promise<LotBills> {
  const { id, name } = await data.get(lots, lotId);
  const { currency, timeZone } = await billingBasics(data);
  const paid = paidByCharge(data);
  const ofThisLot = data.owns(charges, eq(charges.lotId, lotId));
  const rows = await data.tx
    .select({
      id: charges.id,
      kind: charges.kind,
      month: charges.month,
      description: charges.description,
      amount: charges.amount,
      paid: sql`coalesce(${paid.paid}, 0)`.mapWith(Number),
      dueOn: charges.dueOn,
    })
    .from(charges)
    .leftJoin(paid, eq(paid.chargeId, charges.id))
    .where(ofThisLot)
    .orderBy(desc(charges.dueOn), desc(charges.id))
    .limit(pageSize)
    .offset((page - 1) * pageSize);
  const today = dayIn(timeZone, now);
  return {
    lot: { id, name },
    currency,
    ...(await moneyOf(data, lotId)),
    refundRequested: await isRefundRequested(data, lotId),
    items: rows.map((row) => ({
      ...row,
      overdue: row.paid < row.amount && row.dueOn < today,
    })),
    total: await data.tx.$count(charges, ofThisLot),
  };
}
