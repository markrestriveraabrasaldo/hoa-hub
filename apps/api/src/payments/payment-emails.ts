import { pageOf } from '../auth/page-link.js';
import type { EmailMessage } from '../email/email-sender.js';
import { type Day, dayName, monthName } from './hoa-calendar.js';
import { type Centavos, formatAmount } from './money.js';
import type { PaymentNews } from './payments.schema.js';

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
    hoaId,
    hoaName,
    lotName,
    currency,
    bills,
  }: {
    hoaId: number;
    hoaName: string;
    lotName: string;
    currency: string;
    bills: readonly OverdueBill[];
  },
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
      `${appUrl}${pageOf('/bills', hoaId)}`,
      '',
      'If you have already paid, you can ignore this email.',
    ].join('\n'),
  };
}

/** Tells an admin that no monthly bills were made, because the HOA has no monthly amount. */
export function noDuesAmountEmail(
  to: string,
  appUrl: string,
  { hoaId, hoaName, month }: { hoaId: number; hoaName: string; month: Day },
): EmailMessage {
  return {
    to,
    subject: `${hoaName} has no monthly dues amount yet`,
    text: [
      `No bills were made for ${monthName(month)}, because ${hoaName} has no monthly dues amount.`,
      '',
      'Set the amount, and bills start on the next 1st of the month:',
      `${appUrl}${pageOf('/dues/monthly', hoaId)}`,
    ].join('\n'),
  };
}

/** Tells a member what an HOA Admin did with a payment or a refund of their lot. */
export function paymentNewsEmail(
  to: string,
  appUrl: string,
  {
    hoaId,
    hoaName,
    lotName,
    news,
  }: { hoaId: number; hoaName: string; lotName: string; news: PaymentNews },
): EmailMessage {
  const { subject, lines } = wordsFor(news, lotName);
  return {
    to,
    subject,
    text: [
      ...lines,
      '',
      `See the payments of ${lotName} at ${hoaName}:`,
      `${appUrl}${pageOf('/bills/payments', hoaId)}`,
    ].join('\n'),
  };
}

function wordsFor(
  news: PaymentNews,
  lotName: string,
): { readonly subject: string; readonly lines: readonly string[] } {
  switch (news.kind) {
    case 'payment_approved': {
      const received = formatAmount(news.received, news.currency);
      return {
        subject: `A payment for ${lotName} was approved`,
        lines:
          news.received === news.claimed
            ? [`Your HOA Admin approved a payment of ${received}.`]
            : [
                `Your HOA Admin approved a payment, with a different amount than was sent in.`,
                `Sent in: ${formatAmount(news.claimed, news.currency)}`,
                `Received: ${received}`,
              ],
      };
    }
    case 'payment_rejected':
      return {
        subject: `A payment for ${lotName} was rejected`,
        lines: [
          `Your HOA Admin rejected a payment of ${formatAmount(news.amount, news.currency)}. Nothing was paid with it.`,
          `Reason: ${news.reason}`,
        ],
      };
    case 'payment_reversed':
      return {
        subject: `A payment for ${lotName} was reversed`,
        lines: [
          `Your HOA Admin reversed a payment of ${formatAmount(news.amount, news.currency)}. What it paid is owed again.`,
          `Reason: ${news.reason}`,
        ],
      };
    case 'refund_reversed':
      return {
        subject: `A refund to ${lotName} was reversed`,
        lines: [
          `Your HOA Admin reversed a refund of ${formatAmount(news.amount, news.currency)}. The amount is credit again.`,
          `Reason: ${news.reason}`,
        ],
      };
    case 'refund_recorded':
    default:
      return {
        subject: `A refund to ${lotName} was sent`,
        lines: [
          `Your HOA Admin sent back ${formatAmount(news.amount, news.currency)} of your lot’s credit, outside the app.`,
        ],
      };
  }
}
