import { auditEntries } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import type { HoaData } from '../auth/hoa-scope.js';

/** The actions add-manual-payment writes to the audit trail (design Decision 13). */
export const PAYMENT_AUDIT_ACTIONS = {
  duesAmountChanged: 'dues_amount_changed',
  currencyChanged: 'currency_changed',
  partialPaymentsChanged: 'partial_payments_changed',
  paymentDetailsChanged: 'payment_details_changed',
  lotAmountSet: 'lot_amount_set',
  lotAmountRemoved: 'lot_amount_removed',
  chargeAdded: 'charge_added',
  paymentApproved: 'payment_approved',
  paymentRejected: 'payment_rejected',
  paymentRecorded: 'payment_recorded',
  paymentReversed: 'payment_reversed',
  refundRecorded: 'refund_recorded',
  refundReversed: 'refund_reversed',
  supportPaymentsViewed: 'support_payments_viewed',
  supportReceiptViewed: 'support_receipt_viewed',
} as const;
export type PaymentAuditAction = (typeof PAYMENT_AUDIT_ACTIONS)[keyof typeof PAYMENT_AUDIT_ACTIONS];

export interface PaymentAuditEntry {
  readonly action: PaymentAuditAction;
  /** The lot it was about. Left out, it was about the whole HOA. */
  readonly lotId?: number;
  /** Amounts in centavos, dates, and the reason where the spec asks for one. Never a name, an email or an account number. */
  readonly details?: Readonly<Record<string, string | number | boolean | null>>;
}

/** Records what the caller did, in the transaction that does it. */
export async function recordPaymentEvents(
  { tx, hoaId }: HoaData,
  caller: Caller,
  entries: readonly PaymentAuditEntry[],
): Promise<void> {
  if (entries.length === 0) {
    return;
  }
  await tx.insert(auditEntries).values(
    entries.map(({ action, lotId, details = {} }) => ({
      hoaId,
      actorAccountId: caller.accountId,
      action,
      targetType: lotId === undefined ? 'hoa' : 'lot',
      targetId: lotId ?? hoaId,
      details,
    })),
  );
}
