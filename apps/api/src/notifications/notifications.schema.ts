import { sql } from 'drizzle-orm';
import { bigint, check, index, jsonb, pgTable, timestamp } from 'drizzle-orm/pg-core';
import { accounts, estates, hoas } from '../auth/auth.schema.js';
import { createdAt, id, ownerRowSecurity } from '../database/columns.js';

/**
 * What happened at a gate or to a pass. It names rows and never a visitor, so
 * that what is erased there is gone here too.
 */
export type GateNews =
  | { readonly kind: 'scans_paused'; readonly gateName: string; readonly guardAccountId: number }
  | {
      readonly kind: 'checked_in' | 'checked_out' | 'entry_refused';
      readonly gateEventId: number;
    }
  | {
      readonly kind: 'pass_approved' | 'pass_rejected' | 'pass_not_approved';
      readonly passId: number;
    };

/**
 * What happened to the money of a lot, in centavos. The reason an admin gave is
 * not here: it is on the page of the payment.
 */
export type MoneyNews =
  | {
      readonly kind: 'payment_approved';
      readonly paymentId: number;
      /** What was received. */
      readonly amount: number;
      /** What the member had sent in. */
      readonly claimed: number;
      readonly currency: string;
    }
  | {
      readonly kind: 'payment_rejected' | 'payment_reversed';
      readonly paymentId: number;
      readonly amount: number;
      readonly currency: string;
    }
  | {
      readonly kind: 'refund_recorded' | 'refund_reversed';
      readonly amount: number;
      readonly currency: string;
    }
  | {
      readonly kind: 'bills_overdue';
      /** How many bills, and what is still owed on them together. */
      readonly bills: number;
      readonly amount: number;
      readonly currency: string;
      /** When the oldest of them had to be paid. */
      readonly dueOn: string;
    };

/** The privacy policy or the terms changed (add-public-pages). It says no more, and is not emailed. */
export interface SiteNews {
  readonly kind: 'pages_changed';
}

/** An announcement went out (add-announcements). The bell shows it while the person may see the post. */
export interface AnnouncementNews {
  readonly kind: 'announcement';
  readonly announcementId: number;
}

/**
 * A message in the app for one person (add-gate-pass, Decision 9), saved in the
 * transaction that it is about. It is also emailed. The gate-pass module does
 * that for its own, from here, and the payments module from `payment_emails`.
 */
export const notifications = pgTable(
  'notifications',
  {
    id: id(),
    hoaId: bigint({ mode: 'number' }).references(() => hoas.id),
    estateId: bigint({ mode: 'number' }).references(() => estates.id),
    accountId: bigint({ mode: 'number' })
      .notNull()
      .references(() => accounts.id),
    news: jsonb().$type<GateNews | MoneyNews | SiteNews | AnnouncementNews>().notNull(),
    // When the job may send the email. Empty once there is nothing left to send.
    emailAfter: timestamp({ withTimezone: true }),
    // When the phone sender may try (add-phone-notifications). Every new row starts as due, and
    // the sender empties it once nothing is left to send, or at once where the feature is off.
    pushAfter: timestamp({ withTimezone: true }).defaultNow(),
    // When the person opened the list that it is on. Empty while it is new.
    seenAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [
    check('notifications_one_owner', sql`num_nonnulls(${table.hoaId}, ${table.estateId}) = 1`),
    index('notifications_hoa_id_index').on(table.hoaId),
    index('notifications_estate_id_index').on(table.estateId),
    index('notifications_account_id_created_at_index').on(table.accountId, table.createdAt),
    index('notifications_new_index')
      .on(table.accountId)
      .where(sql`${table.seenAt} IS NULL`),
    index('notifications_email_after_index')
      .on(table.emailAfter)
      .where(sql`${table.emailAfter} IS NOT NULL`),
    index('notifications_push_after_index')
      .on(table.pushAfter)
      .where(sql`${table.pushAfter} IS NOT NULL`),
    ownerRowSecurity('notifications_hoa_scope', table.hoaId, table.estateId),
  ],
);
