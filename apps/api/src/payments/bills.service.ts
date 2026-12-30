import { Injectable } from '@nestjs/common';
import { desc, eq, sql } from 'drizzle-orm';
import type { Page } from '../auth/auth-input.js';
import { lots } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import { HoaScope } from '../auth/hoa-scope.js';
import { type LotSearch, type LotView, nameContains } from '../auth/lots.service.js';
import { ForbiddenError, NotFoundError } from '../errors/app-errors.js';
import { billingBasics } from './dues-settings.service.js';
import { type Day, dayIn } from './hoa-calendar.js';
import { type LotMoney, moneyByLot, moneyOf, paidByCharge } from './ledger.js';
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
    const bills = await this.ofLot(caller, lotId, page, now);
    const toPay = await this.scope.runFor(caller, async (data) => {
      const { timeZone } = await billingBasics(data);
      return toPayOf(data, caller, lotId, { timeZone, now });
    });
    return { ...bills, toPay };
  }

  /** An admin sees any lot of their HOA. For a member, every lot but their own does not exist. */
  async ofLot(
    caller: Caller,
    lotId: number,
    { page, pageSize }: { page: number; pageSize: number },
    now = new Date(),
  ): Promise<LotBills> {
    const { membership } = caller;
    if (membership?.role !== 'hoa_admin' && membership?.lotId !== lotId) {
      throw new NotFoundError();
    }
    return this.scope.runFor(caller, async (data) => {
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
    });
  }

  /** Every lot of the HOA with its balance and credit, for its admins. */
  balances(caller: Caller, { search, page, pageSize }: LotSearch): Promise<Page<LotMoneyView>> {
    return this.scope.runFor(caller, async (data) => {
      const { currency } = await billingBasics(data);
      const money = moneyByLot(data);
      const matching = data.owns(lots, nameContains(search));
      const rows = await data.tx
        .select({
          id: lots.id,
          name: lots.name,
          balance: money.balance,
          credit: money.credit,
        })
        .from(lots)
        .innerJoin(money, eq(money.lotId, lots.id))
        .where(matching)
        .orderBy(sql`${lots.name} COLLATE natural_order`, lots.id)
        .limit(pageSize)
        .offset((page - 1) * pageSize);
      return {
        items: rows.map((row) => ({ ...row, currency })),
        total: await data.tx.$count(lots, matching),
      };
    });
  }
}
