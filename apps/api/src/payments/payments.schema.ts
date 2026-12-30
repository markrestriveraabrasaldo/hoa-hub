import { type SQL, sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { accounts, hoas, lots } from '../auth/auth.schema.js';
import { createdAt, hoaRowSecurity, id, updatedAt } from '../database/columns.js';
import { MAX_AMOUNT } from './money.js';

/**
 * The add-manual-payment tables (design Decision 1): a ledger for each lot. What
 * a lot owes and its credit are always worked out from these rows, and are
 * never stored. Columns hold only what the proposal lists (DB-14). Later
 * tasks add columns as they need them, each through its own migration.
 */

const hoaId = () =>
  bigint({ mode: 'number' })
    .notNull()
    .references(() => hoas.id);
const accountId = () => bigint({ mode: 'number' }).references(() => accounts.id);
const rowId = () => bigint({ mode: 'number' });
/** Whole centavos. */
const amount = () => bigint({ mode: 'number' });

function isAmount(column: AnyPgColumn): SQL {
  return sql`${column} BETWEEN 1 AND ${sql.raw(String(MAX_AMOUNT))}`;
}

function isFirstOfMonth(column: AnyPgColumn): SQL {
  return sql`EXTRACT(DAY FROM ${column}) = 1`;
}

export const PAYMENT_METHODS = ['gcash', 'bank_transfer', 'cash', 'other'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_STATUSES = ['pending', 'approved', 'rejected', 'cancelled'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const CHARGE_KINDS = ['monthly_dues', 'one_off'] as const;
export type ChargeKind = (typeof CHARGE_KINDS)[number];

/** What to do with money above the balance. */
export const EXTRA_MONEY_CHOICES = ['credit', 'refund'] as const;
export type ExtraMoneyChoice = (typeof EXTRA_MONEY_CHOICES)[number];

/** How one HOA bills its lots. The billing job adds the row of an HOA that has none. */
export const duesSettings = pgTable(
  'dues_settings',
  {
    id: id(),
    hoaId: hoaId(),
    // Empty until an admin sets it. No monthly bills are made without it.
    monthlyAmount: amount(),
    currency: text().notNull().default('PHP'),
    timeZone: text().notNull().default('Asia/Manila'),
    // The day of the month a monthly bill is due.
    dueDay: integer().notNull().default(15),
    partialPaymentsAllowed: boolean().notNull().default(true),
    // Where to send money, in the admin's own words. Empty until an admin sets it.
    paymentDetails: text(),
    // The last month the billing job is done with, as its 1st (Decision 10).
    billedThrough: date({ mode: 'string' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    unique('dues_settings_hoa_id_unique').on(table.hoaId),
    check('dues_settings_monthly_amount_valid', isAmount(table.monthlyAmount)),
    check('dues_settings_currency_valid', sql`${table.currency} ~ '^[A-Z]{3}$'`),
    // Every month has a 28th.
    check('dues_settings_due_day_valid', sql`${table.dueDay} BETWEEN 1 AND 28`),
    check('dues_settings_billed_through_first_of_month', isFirstOfMonth(table.billedThrough)),
    check(
      'dues_settings_payment_details_length',
      sql`char_length(${table.paymentDetails}) BETWEEN 1 AND 2000`,
    ),
    hoaRowSecurity('dues_settings_hoa_scope', table.hoaId),
  ],
);

/** A monthly amount for one lot, used instead of the HOA's from the month it starts. */
export const lotDuesOverrides = pgTable(
  'lot_dues_overrides',
  {
    id: id(),
    hoaId: hoaId(),
    lotId: rowId().notNull(),
    monthlyAmount: amount().notNull(),
    // The 1st of the first month it is used for.
    startsOn: date({ mode: 'string' }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    check('lot_dues_overrides_monthly_amount_valid', isAmount(table.monthlyAmount)),
    check('lot_dues_overrides_starts_on_first_of_month', isFirstOfMonth(table.startsOn)),
    foreignKey({
      name: 'lot_dues_overrides_lot_in_same_hoa',
      columns: [table.lotId, table.hoaId],
      foreignColumns: [lots.id, lots.hoaId],
    }),
    unique('lot_dues_overrides_lot_id_starts_on_unique').on(table.lotId, table.startsOn),
    index('lot_dues_overrides_hoa_id_lot_id_index').on(table.hoaId, table.lotId),
    hoaRowSecurity('lot_dues_overrides_hoa_scope', table.hoaId),
  ],
);

/** One line a lot owes: a month's dues, or a one-off charge with a description. */
export const charges = pgTable(
  'charges',
  {
    id: id(),
    hoaId: hoaId(),
    lotId: rowId().notNull(),
    kind: text({ enum: CHARGE_KINDS }).notNull(),
    // The 1st of the month the dues are for. Empty for a one-off charge.
    month: date({ mode: 'string' }),
    // What a one-off charge is for. Empty for monthly dues.
    description: text(),
    amount: amount().notNull(),
    dueOn: date({ mode: 'string' }).notNull(),
    // Emails about this charge being overdue: how many, and the day of the last.
    remindersSent: integer().notNull().default(0),
    lastRemindedOn: date({ mode: 'string' }),
    createdAt: createdAt(),
  },
  (table) => [
    check('charges_kind_valid', sql`${table.kind} IN ('monthly_dues', 'one_off')`),
    check(
      'charges_month_only_for_dues',
      sql`(${table.kind} = 'monthly_dues') = (${table.month} IS NOT NULL)`,
    ),
    check(
      'charges_description_only_for_one_off',
      sql`(${table.kind} = 'one_off') = (${table.description} IS NOT NULL)`,
    ),
    check('charges_month_first_of_month', isFirstOfMonth(table.month)),
    check('charges_description_length', sql`char_length(${table.description}) BETWEEN 1 AND 200`),
    check('charges_amount_valid', isAmount(table.amount)),
    // At most 3 reminders for one bill (billing spec, "Reminder limit").
    check('charges_reminders_sent_valid', sql`${table.remindersSent} BETWEEN 0 AND 3`),
    foreignKey({
      name: 'charges_lot_in_same_hoa',
      columns: [table.lotId, table.hoaId],
      foreignColumns: [lots.id, lots.hoaId],
    }),
    // One monthly bill per lot and month. One-off charges have no month, so they never clash.
    unique('charges_lot_id_month_unique').on(table.lotId, table.month),
    unique('charges_id_hoa_id_unique').on(table.id, table.hoaId),
    index('charges_hoa_id_lot_id_due_on_index').on(table.hoaId, table.lotId, table.dueOn),
    hoaRowSecurity('charges_hoa_scope', table.hoaId),
  ],
);

/**
 * Money someone says they sent, or that an admin recorded. hoa-hub never moves
 * the money itself. Once approved, a payment is never changed: a correction is
 * a row in `reversals`.
 */
export const payments = pgTable(
  'payments',
  {
    id: id(),
    hoaId: hoaId(),
    lotId: rowId().notNull(),
    submittedByAccountId: accountId().notNull(),
    status: text({ enum: PAYMENT_STATUSES }).notNull().default('pending'),
    amountClaimed: amount().notNull(),
    paidOn: date({ mode: 'string' }).notNull(),
    method: text({ enum: PAYMENT_METHODS }).notNull(),
    // As typed. `CASH` stands for a payment that has none.
    referenceNumber: text(),
    // The same reference however it is typed: no spaces or dashes, in capitals (Decision 8).
    referenceKey: text().generatedAlwaysAs(
      (): SQL => sql`upper(regexp_replace(${payments.referenceNumber}, '[\\s-]', '', 'g'))`,
    ),
    extraMoney: text({ enum: EXTRA_MONEY_CHOICES }).notNull().default('credit'),
    // Made by the form, so a double tap or a retry saves one payment (Decision 9).
    submissionKey: uuid().notNull(),
    // Goes up with every edit, so an admin cannot approve what they have not seen (Decision 5).
    version: integer().notNull().default(1),
    amountReceived: amount(),
    reviewedByAccountId: accountId(),
    reviewedAt: timestamp({ withTimezone: true }),
    rejectionReason: text(),
    // What an admin wrote beside a payment without a reference number.
    note: text(),
    // The reversed payment this one replaces, when it was put on the wrong lot (Decision 6).
    replacesPaymentId: rowId(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    check(
      'payments_status_valid',
      sql`${table.status} IN ('pending', 'approved', 'rejected', 'cancelled')`,
    ),
    check(
      'payments_method_valid',
      sql`${table.method} IN ('gcash', 'bank_transfer', 'cash', 'other')`,
    ),
    check('payments_extra_money_valid', sql`${table.extraMoney} IN ('credit', 'refund')`),
    check('payments_amount_claimed_valid', isAmount(table.amountClaimed)),
    check('payments_amount_received_valid', isAmount(table.amountReceived)),
    check(
      'payments_reference_number_length',
      sql`char_length(${table.referenceNumber}) <= 100 AND ${table.referenceKey} <> ''`,
    ),
    check(
      'payments_rejection_reason_length',
      sql`char_length(${table.rejectionReason}) BETWEEN 1 AND 500`,
    ),
    check('payments_note_length', sql`char_length(${table.note}) BETWEEN 1 AND 500`),
    // Only an approved payment has an amount received, and it always has a reference number.
    check(
      'payments_approved_is_complete',
      sql`(${table.status} = 'approved') = (${table.amountReceived} IS NOT NULL) AND (${table.status} <> 'approved' OR ${table.referenceNumber} IS NOT NULL)`,
    ),
    check(
      'payments_rejected_has_reason',
      sql`(${table.status} = 'rejected') = (${table.rejectionReason} IS NOT NULL)`,
    ),
    check(
      'payments_reviewed_has_reviewer',
      sql`(${table.status} IN ('approved', 'rejected')) = (${table.reviewedByAccountId} IS NOT NULL) AND (${table.reviewedByAccountId} IS NULL) = (${table.reviewedAt} IS NULL)`,
    ),
    foreignKey({
      name: 'payments_lot_in_same_hoa',
      columns: [table.lotId, table.hoaId],
      foreignColumns: [lots.id, lots.hoaId],
    }),
    foreignKey({
      name: 'payments_replaces_payment_in_same_hoa',
      columns: [table.replacesPaymentId, table.hoaId],
      foreignColumns: [table.id, table.hoaId],
    }),
    // The replacement carries the number of the payment it replaces and no
    // other, because the index on reference numbers below leaves it out. A
    // trigger (migration 0014) also asks that the other payment is reversed.
    foreignKey({
      name: 'payments_replaces_payment_with_same_reference',
      columns: [table.replacesPaymentId, table.referenceKey],
      foreignColumns: [table.id, table.referenceKey],
    }),
    unique('payments_id_hoa_id_unique').on(table.id, table.hoaId),
    unique('payments_id_reference_key_unique').on(table.id, table.referenceKey),
    unique('payments_replaces_payment_id_unique').on(table.replacesPaymentId),
    unique('payments_hoa_id_submission_key_unique').on(table.hoaId, table.submissionKey),
    // A reference number is used once in an HOA. `CASH` is not a number. A
    // payment moved to the right lot keeps its number, which the reversed
    // payment it replaces still holds here.
    uniqueIndex('payments_hoa_id_reference_key_unique')
      .on(table.hoaId, table.referenceKey)
      .where(
        sql`${table.status} IN ('pending', 'approved') AND ${table.referenceKey} <> 'CASH' AND ${table.replacesPaymentId} IS NULL`,
      ),
    index('payments_hoa_id_status_created_at_index').on(table.hoaId, table.status, table.createdAt),
    index('payments_hoa_id_lot_id_index').on(table.hoaId, table.lotId),
    index('payments_submitted_by_account_id_index').on(table.submittedByAccountId),
    index('payments_reviewed_by_account_id_index').on(table.reviewedByAccountId),
    hoaRowSecurity('payments_hoa_scope', table.hoaId),
  ],
);

/** How much of an approved payment went to which charge. Counts for nothing once the payment is reversed. */
export const allocations = pgTable(
  'allocations',
  {
    id: id(),
    hoaId: hoaId(),
    paymentId: rowId().notNull(),
    chargeId: rowId().notNull(),
    amount: amount().notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    check('allocations_amount_valid', isAmount(table.amount)),
    foreignKey({
      name: 'allocations_payment_in_same_hoa',
      columns: [table.paymentId, table.hoaId],
      foreignColumns: [payments.id, payments.hoaId],
    }),
    foreignKey({
      name: 'allocations_charge_in_same_hoa',
      columns: [table.chargeId, table.hoaId],
      foreignColumns: [charges.id, charges.hoaId],
    }),
    index('allocations_hoa_id_payment_id_index').on(table.hoaId, table.paymentId),
    index('allocations_hoa_id_charge_id_index').on(table.hoaId, table.chargeId),
    hoaRowSecurity('allocations_hoa_scope', table.hoaId),
  ],
);

/**
 * The receipt of a payment (Decisions 7 to 9). The row is written before the
 * file is stored, so a file that ends up with no payment is found and deleted.
 * It stays when its file is deleted: the fingerprints still catch a reused receipt.
 */
export const receipts = pgTable(
  'receipts',
  {
    id: id(),
    hoaId: hoaId(),
    // Empty until its payment is saved.
    paymentId: rowId(),
    // Where the file is. Empty once it is deleted.
    fileKey: uuid(),
    fileType: text({ enum: ['image/jpeg', 'image/png', 'application/pdf'] }).notNull(),
    exactFingerprint: text().notNull(),
    visualFingerprint: text().notNull(),
    // The earlier receipt this one looks most like, if it looks like any.
    looksLikeReceiptId: rowId(),
    // When a member put another receipt in its place.
    replacedAt: timestamp({ withTimezone: true }),
    // From when on the cleanup job may delete the file. Empty while it is needed.
    deleteAfter: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [
    check(
      'receipts_unused_is_deleted',
      sql`${table.paymentId} IS NOT NULL OR ${table.deleteAfter} IS NOT NULL`,
    ),
    foreignKey({
      name: 'receipts_payment_in_same_hoa',
      columns: [table.paymentId, table.hoaId],
      foreignColumns: [payments.id, payments.hoaId],
    }),
    foreignKey({
      name: 'receipts_looks_like_receipt_in_same_hoa',
      columns: [table.looksLikeReceiptId, table.hoaId],
      foreignColumns: [table.id, table.hoaId],
    }),
    unique('receipts_id_hoa_id_unique').on(table.id, table.hoaId),
    unique('receipts_file_key_unique').on(table.fileKey),
    uniqueIndex('receipts_payment_id_unique')
      .on(table.paymentId)
      .where(sql`${table.replacedAt} IS NULL`),
    index('receipts_hoa_id_exact_fingerprint_index').on(table.hoaId, table.exactFingerprint),
    index('receipts_payment_id_index').on(table.paymentId),
    index('receipts_looks_like_receipt_id_index').on(table.looksLikeReceiptId),
    index('receipts_delete_after_index')
      .on(table.deleteAfter)
      .where(sql`${table.fileKey} IS NOT NULL`),
    hoaRowSecurity('receipts_hoa_scope', table.hoaId),
  ],
);

/**
 * A member asked for the credit of their lot back. It is open until a refund
 * is recorded, or until bills have used the credit.
 */
export const refundRequests = pgTable(
  'refund_requests',
  {
    id: id(),
    hoaId: hoaId(),
    lotId: rowId().notNull(),
    requestedByAccountId: accountId().notNull(),
    createdAt: createdAt(),
    closedAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    foreignKey({
      name: 'refund_requests_lot_in_same_hoa',
      columns: [table.lotId, table.hoaId],
      foreignColumns: [lots.id, lots.hoaId],
    }),
    uniqueIndex('refund_requests_lot_id_open_unique')
      .on(table.lotId)
      .where(sql`${table.closedAt} IS NULL`),
    index('refund_requests_hoa_id_lot_id_index').on(table.hoaId, table.lotId),
    index('refund_requests_requested_by_account_id_index').on(table.requestedByAccountId),
    hoaRowSecurity('refund_requests_hoa_scope', table.hoaId),
  ],
);

/** Credit an admin sent back to a lot, outside the app. */
export const refunds = pgTable(
  'refunds',
  {
    id: id(),
    hoaId: hoaId(),
    lotId: rowId().notNull(),
    amount: amount().notNull(),
    method: text({ enum: PAYMENT_METHODS }).notNull(),
    referenceNumber: text().notNull(),
    recordedByAccountId: accountId().notNull(),
    // Made by the form, so a double tap or a retry records one refund.
    submissionKey: uuid().notNull().defaultRandom(),
    createdAt: createdAt(),
  },
  (table) => [
    check('refunds_amount_valid', isAmount(table.amount)),
    check(
      'refunds_method_valid',
      sql`${table.method} IN ('gcash', 'bank_transfer', 'cash', 'other')`,
    ),
    check(
      'refunds_reference_number_length',
      sql`char_length(${table.referenceNumber}) BETWEEN 1 AND 100`,
    ),
    foreignKey({
      name: 'refunds_lot_in_same_hoa',
      columns: [table.lotId, table.hoaId],
      foreignColumns: [lots.id, lots.hoaId],
    }),
    unique('refunds_hoa_id_submission_key_unique').on(table.hoaId, table.submissionKey),
    unique('refunds_id_hoa_id_unique').on(table.id, table.hoaId),
    index('refunds_hoa_id_lot_id_index').on(table.hoaId, table.lotId),
    index('refunds_recorded_by_account_id_index').on(table.recordedByAccountId),
    hoaRowSecurity('refunds_hoa_scope', table.hoaId),
  ],
);

/** Undoes one approved payment or one refund, once, and says why. */
export const reversals = pgTable(
  'reversals',
  {
    id: id(),
    hoaId: hoaId(),
    paymentId: rowId(),
    refundId: rowId(),
    reason: text().notNull(),
    reversedByAccountId: accountId().notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    check('reversals_one_target', sql`num_nonnulls(${table.paymentId}, ${table.refundId}) = 1`),
    check('reversals_reason_length', sql`char_length(${table.reason}) BETWEEN 1 AND 500`),
    foreignKey({
      name: 'reversals_payment_in_same_hoa',
      columns: [table.paymentId, table.hoaId],
      foreignColumns: [payments.id, payments.hoaId],
    }),
    foreignKey({
      name: 'reversals_refund_in_same_hoa',
      columns: [table.refundId, table.hoaId],
      foreignColumns: [refunds.id, refunds.hoaId],
    }),
    unique('reversals_payment_id_unique').on(table.paymentId),
    unique('reversals_refund_id_unique').on(table.refundId),
    index('reversals_hoa_id_index').on(table.hoaId),
    index('reversals_reversed_by_account_id_index').on(table.reversedByAccountId),
    hoaRowSecurity('reversals_hoa_scope', table.hoaId),
  ],
);

/** What an email tells the members of a lot about their money. Amounts in centavos. */
export type PaymentNews =
  | {
      readonly kind: 'payment_approved';
      readonly paymentId: number;
      readonly claimed: number;
      readonly received: number;
      readonly currency: string;
    }
  | {
      readonly kind: 'payment_rejected' | 'payment_reversed';
      readonly paymentId: number;
      readonly amount: number;
      readonly currency: string;
      readonly reason: string;
    }
  | {
      readonly kind: 'refund_reversed';
      readonly amount: number;
      readonly currency: string;
      readonly reason: string;
    }
  | { readonly kind: 'refund_recorded'; readonly amount: number; readonly currency: string };

/**
 * Emails that still have to be sent, one row for each person. Saved together
 * with what they are about, so an email service that is down loses nothing
 * (design Decision 12). A row is deleted once its email is sent.
 */
export const paymentEmails = pgTable(
  'payment_emails',
  {
    id: id(),
    hoaId: hoaId(),
    lotId: rowId().notNull(),
    accountId: accountId().notNull(),
    news: jsonb().$type<PaymentNews>().notNull(),
    // The hourly job leaves it alone until then, so it is not sent twice at once.
    retryAfter: timestamp({ withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    foreignKey({
      name: 'payment_emails_lot_in_same_hoa',
      columns: [table.lotId, table.hoaId],
      foreignColumns: [lots.id, lots.hoaId],
    }),
    index('payment_emails_retry_after_index').on(table.retryAfter),
    index('payment_emails_hoa_id_lot_id_index').on(table.hoaId, table.lotId),
    index('payment_emails_account_id_index').on(table.accountId),
    hoaRowSecurity('payment_emails_hoa_scope', table.hoaId),
  ],
);
