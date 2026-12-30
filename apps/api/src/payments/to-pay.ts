import { and, asc, desc, eq, gt, lte, sql } from 'drizzle-orm';
import type { Caller } from '../auth/caller.js';
import type { HoaData } from '../auth/hoa-scope.js';
import { sinceTheyJoined } from '../auth/since-joined.js';
import { type Day, dayIn, monthAfter, monthOf } from './hoa-calendar.js';
import { paidByCharge } from './ledger.js';
import type { Centavos } from './money.js';
import { charges, duesSettings, lotDuesOverrides, payments } from './payments.schema.js';

interface UnpaidBill {
  readonly unpaid: Centavos;
  readonly dueOn: Day;
  readonly month: Day | null;
  readonly description: string | null;
}

/** Bills that are paid at the same time. The day, the month and the description are of the oldest. */
interface Owed {
  readonly amount: Centavos;
  readonly bills: number;
  readonly dueOn: Day;
  readonly month: Day | null;
  readonly description: string | null;
}

/** The one thing a member should do next about their bills (what-to-do-next spec). */
export interface ToPay {
  /** What day it is where the HOA is. */
  readonly today: Day;
  /** Payments that wait for an admin. The two below are what is left without them. */
  readonly beingChecked: { readonly amount: Centavos; readonly sentOn: Day } | null;
  readonly overdue: Owed | null;
  /** The bills with the nearest due date. */
  readonly next: Owed | null;
  /** The next monthly dues, when no bill is open. Empty when the HOA has set no amount. */
  readonly nextDues: { readonly month: Day; readonly amount: Centavos } | null;
}

/** Splits what is owed, oldest bill first, as it is after the money that waits is used for the oldest. */
export function splitOwed(
  unpaid: readonly UnpaidBill[],
  waiting: Centavos,
  today: Day,
): Pick<ToPay, 'overdue' | 'next'> {
  let money = waiting;
  const left = unpaid
    .map((bill) => {
      const used = Math.min(money, bill.unpaid);
      money -= used;
      return { ...bill, unpaid: bill.unpaid - used };
    })
    .filter((bill) => bill.unpaid > 0);
  const nearest = left.find(({ dueOn }) => dueOn >= today)?.dueOn;
  return {
    overdue: together(left.filter(({ dueOn }) => dueOn < today)),
    next: together(left.filter(({ dueOn }) => dueOn === nearest)),
  };
}

function together(bills: readonly UnpaidBill[]): Owed | null {
  const [oldest] = bills;
  if (oldest === undefined) {
    return null;
  }
  const { dueOn, month, description } = oldest;
  const amount = bills.reduce((sum, { unpaid }) => sum + unpaid, 0);
  return { amount, bills: bills.length, dueOn, month, description };
}

export async function toPayOf(
  data: HoaData,
  caller: Caller,
  lotId: number,
  { timeZone, now }: { readonly timeZone: string; readonly now: Date },
): Promise<ToPay> {
  const today = dayIn(timeZone, now);
  const paid = paidByCharge(data);
  const unpaid = sql`${charges.amount} - coalesce(${paid.paid}, 0)`.mapWith(Number);
  const bills = await data.tx
    .select({
      unpaid,
      dueOn: charges.dueOn,
      month: charges.month,
      description: charges.description,
    })
    .from(charges)
    .leftJoin(paid, eq(paid.chargeId, charges.id))
    .where(and(data.owns(charges, eq(charges.lotId, lotId)), gt(unpaid, 0)))
    .orderBy(asc(charges.dueOn), asc(charges.id));
  const waiting = await data.tx
    .select({ amount: payments.amountClaimed, sentAt: payments.createdAt })
    .from(payments)
    .where(
      data.owns(
        payments,
        eq(payments.lotId, lotId),
        eq(payments.status, 'pending'),
        sinceTheyJoined(data, caller, payments.createdAt),
      ),
    )
    .orderBy(desc(payments.id));
  const [latest] = waiting;
  const amount = waiting.reduce((sum, payment) => sum + payment.amount, 0);
  return {
    today,
    beingChecked: latest === undefined ? null : { amount, sentOn: dayIn(timeZone, latest.sentAt) },
    ...splitOwed(bills, amount, today),
    nextDues: bills.length === 0 ? await nextDuesOf(data, lotId, today) : null,
  };
}

/** What `BillingJobService` will bill this lot next, as things are now. */
async function nextDuesOf(data: HoaData, lotId: number, today: Day): Promise<ToPay['nextDues']> {
  const [settings] = await data.tx
    .select({
      monthlyAmount: duesSettings.monthlyAmount,
      billedThrough: duesSettings.billedThrough,
    })
    .from(duesSettings)
    .where(data.owns(duesSettings));
  if (settings === undefined || settings.monthlyAmount === null) {
    return null;
  }
  const month = monthAfter(settings.billedThrough ?? monthOf(today));
  const [custom] = await data.tx
    .select({ amount: lotDuesOverrides.monthlyAmount })
    .from(lotDuesOverrides)
    .where(
      data.owns(
        lotDuesOverrides,
        eq(lotDuesOverrides.lotId, lotId),
        lte(lotDuesOverrides.startsOn, month),
      ),
    )
    .orderBy(desc(lotDuesOverrides.startsOn))
    .limit(1);
  return { month, amount: custom?.amount ?? settings.monthlyAmount };
}
