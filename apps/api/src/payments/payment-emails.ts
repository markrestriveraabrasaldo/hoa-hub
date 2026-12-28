import type { EmailMessage } from '../email/email-sender.js';
import { type Day, dayName, monthName } from './hoa-calendar.js';
import { type Centavos, formatAmount } from './money.js';

/**
 * Every email add-manual-payment sends. They hold amounts, the lot and a link
 * into the app, never a receipt photo or a reference number (Decision 12).
 */

export interface OverdueBill {
  readonly month: Day | null;
  readonly description: string | null;
  readonly dueOn: Day;
  readonly unpaid: Centavos;
}

/** Tells a member that bills of their lot are past their due date. */
export function billsOverdueEmail(
  to: string,
  appUrl: string,
  {
    hoaName,
    lotName,
    currency,
    bills,
  }: { hoaName: string; lotName: string; currency: string; bills: readonly OverdueBill[] },
): EmailMessage {
  return {
    to,
    subject: `${lotName} has ${bills.length === 1 ? 'a bill' : 'bills'} past the due date`,
    text: [
      `These bills of ${lotName} at ${hoaName} are not fully paid yet:`,
      '',
      ...bills.map(
        ({ month, description, dueOn, unpaid }) =>
          `- ${month === null ? (description ?? '') : `${monthName(month)} dues`}: ` +
          `${formatAmount(unpaid, currency)}, was due ${dayName(dueOn)}`,
      ),
      '',
      'See your bills:',
      `${appUrl}/bills`,
      '',
      'If you have already paid, you can ignore this email.',
    ].join('\n'),
  };
}

/** Tells an admin that no monthly bills were made, because the HOA has no monthly amount. */
export function noDuesAmountEmail(
  to: string,
  appUrl: string,
  { hoaName, month }: { hoaName: string; month: Day },
): EmailMessage {
  return {
    to,
    subject: `${hoaName} has no monthly dues amount yet`,
    text: [
      `No bills were made for ${monthName(month)}, because ${hoaName} has no monthly dues amount.`,
      '',
      'Set the amount, and bills start on the next 1st of the month:',
      `${appUrl}/dues`,
    ].join('\n'),
  };
}
