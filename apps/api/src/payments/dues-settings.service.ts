import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { hoas } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import { type HoaData, HoaScope } from '../auth/hoa-scope.js';
import { dayIn, monthOf } from './hoa-calendar.js';
import type { Centavos } from './money.js';
import {
  PAYMENT_AUDIT_ACTIONS,
  type PaymentAuditEntry,
  recordPaymentEvents,
} from './payment-audit.js';
import { duesSettings } from './payments.schema.js';

export interface DuesSettingsView {
  /** Empty until an admin sets it. No monthly bills are made without it. */
  readonly monthlyAmount: Centavos | null;
  readonly currency: string;
  readonly partialPaymentsAllowed: boolean;
  /** Where members send money, in the admin's own words. */
  readonly paymentDetails: string | null;
}

/** What an admin may change. A field that is left out stays as it is. */
export interface DuesSettingsChange {
  readonly monthlyAmount?: Centavos | undefined;
  readonly currency?: string | undefined;
  readonly partialPaymentsAllowed?: boolean | undefined;
  readonly paymentDetails?: string | null | undefined;
}

type SettingsRow = typeof duesSettings.$inferSelect;

/** An HOA's dues amount and payment settings (billing spec, "HOA dues settings"). */
@Injectable()
export class DuesSettingsService {
  constructor(private readonly scope: HoaScope) {}

  get(caller: Caller): Promise<DuesSettingsView> {
    return this.scope.runFor(caller, async (data) => viewOf(await lockSettings(data)));
  }

  change(caller: Caller, change: DuesSettingsChange, now = new Date()): Promise<DuesSettingsView> {
    return this.scope.runFor(caller, async (data) => {
      const before = await lockSettings(data);
      const wanted = {
        monthlyAmount: change.monthlyAmount ?? before.monthlyAmount,
        currency: change.currency ?? before.currency,
        partialPaymentsAllowed: change.partialPaymentsAllowed ?? before.partialPaymentsAllowed,
        paymentDetails:
          change.paymentDetails === undefined ? before.paymentDetails : change.paymentDetails,
      };
      const entries = changesBetween(before, wanted);
      if (entries.length === 0) {
        return viewOf(before);
      }

      // The first bills are made on the next 1st, not for the month that has already begun.
      // Never earlier than what is billed already, so no month is billed twice.
      const thisMonth = monthOf(dayIn(before.timeZone, now));
      const billedThrough =
        before.billedThrough !== null && before.billedThrough > thisMonth
          ? before.billedThrough
          : thisMonth;
      const startsBilling = before.monthlyAmount === null && wanted.monthlyAmount !== null;
      await data.tx
        .update(duesSettings)
        .set({ ...wanted, ...(startsBilling ? { billedThrough } : {}), updatedAt: now })
        .where(data.owns(duesSettings));
      await recordPaymentEvents(data, caller, entries);
      return wanted;
    });
  }
}

/**
 * The HOA's settings, locked until the transaction ends. An HOA that has none
 * yet gets the defaults, with its first month as the last one billed.
 */
export async function lockSettings(data: HoaData): Promise<SettingsRow> {
  const { tx, hoaId } = data;
  await tx.insert(duesSettings).values({ hoaId }).onConflictDoNothing();
  const [settings] = await tx
    .select()
    .from(duesSettings)
    .where(data.owns(duesSettings))
    .for('update');
  if (settings === undefined) {
    throw new Error('The database did not return the settings.');
  }
  if (settings.billedThrough !== null) {
    return settings;
  }
  const [hoa] = await tx.select({ createdAt: hoas.createdAt }).from(hoas).where(eq(hoas.id, hoaId));
  const billedThrough = monthOf(dayIn(settings.timeZone, hoa?.createdAt ?? new Date()));
  await tx.update(duesSettings).set({ billedThrough }).where(data.owns(duesSettings));
  return { ...settings, billedThrough };
}

/**
 * For when the dues are turned on again (hoa-features spec, "Dues that are
 * off"). The months that began since they were turned off are left out for good.
 */
export async function skipMonthsOff(data: HoaData, offSince: Date, now: Date): Promise<void> {
  const { billedThrough, timeZone } = await lockSettings(data);
  const thisMonth = monthOf(dayIn(timeZone, now));
  const isLater = billedThrough === null || billedThrough < thisMonth;
  if (isLater && monthOf(dayIn(timeZone, offSince)) < thisMonth) {
    await data.tx
      .update(duesSettings)
      .set({ billedThrough: thisMonth })
      .where(data.owns(duesSettings));
  }
}

/** Of an HOA that has not saved any settings, and of an estate, which has none. */
export const USUAL_TIME_ZONE = 'Asia/Manila';

/** The currency of the HOA's amounts, and its time zone, without changing anything. */
export async function billingBasics(
  data: HoaData,
): Promise<{ readonly currency: string; readonly timeZone: string }> {
  const [settings] = await data.tx
    .select({ currency: duesSettings.currency, timeZone: duesSettings.timeZone })
    .from(duesSettings)
    .where(data.owns(duesSettings));
  return settings ?? { currency: 'PHP', timeZone: USUAL_TIME_ZONE };
}

function viewOf(row: SettingsRow): DuesSettingsView {
  const { monthlyAmount, currency, partialPaymentsAllowed, paymentDetails } = row;
  return { monthlyAmount, currency, partialPaymentsAllowed, paymentDetails };
}

/** One audit entry for each setting that really changed. */
function changesBetween(before: DuesSettingsView, after: DuesSettingsView): PaymentAuditEntry[] {
  const entries: PaymentAuditEntry[] = [];
  if (before.monthlyAmount !== after.monthlyAmount) {
    entries.push({
      action: PAYMENT_AUDIT_ACTIONS.duesAmountChanged,
      details: { from: before.monthlyAmount, to: after.monthlyAmount, currency: after.currency },
    });
  }
  if (before.currency !== after.currency) {
    entries.push({
      action: PAYMENT_AUDIT_ACTIONS.currencyChanged,
      details: { from: before.currency, to: after.currency },
    });
  }
  if (before.partialPaymentsAllowed !== after.partialPaymentsAllowed) {
    entries.push({
      action: PAYMENT_AUDIT_ACTIONS.partialPaymentsChanged,
      details: { to: after.partialPaymentsAllowed },
    });
  }
  if (before.paymentDetails !== after.paymentDetails) {
    // Not the details themselves: they can hold someone's name and number, and an entry stays for good.
    entries.push({ action: PAYMENT_AUDIT_ACTIONS.paymentDetailsChanged });
  }
  return entries;
}
