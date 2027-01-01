import { bigint, index, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { accounts, hoas, memberships } from '../auth/auth.schema.js';
import { createdAt, hoaRowSecurity, id } from '../database/columns.js';
import { notifications } from '../notifications/notifications.schema.js';

/** The groups of news a person can turn off for their phone (add-phone-notifications, Decision 5). */
export const PUSH_GROUPS = ['visitors', 'payments', 'announcements'] as const;
export type PushGroup = (typeof PUSH_GROUPS)[number];

/** How a try for one device ended. Empty while the answer of the carrying service is not in yet. */
export const PUSH_ENDINGS = ['taken', 'given_up'] as const;
export type PushEnding = (typeof PUSH_ENDINGS)[number];

/**
 * A phone or a browser that a person turned notifications on for (Decision 1).
 * It belongs to the account, like a session, and to no HOA. Every query names
 * the account. Never log the address or the keys: whoever has them can send
 * that device a notification.
 */
export const pushDevices = pgTable(
  'push_devices',
  {
    id: id(),
    accountId: bigint({ mode: 'number' })
      .notNull()
      .references(() => accounts.id),
    // Where the carrying service takes messages for this device, as the browser gave it.
    address: text().notNull(),
    // A hash of the address, because an address is too long to be unique by itself.
    addressHash: text().notNull(),
    // The two keys of the device, which only it can read messages with.
    p256dh: text().notNull(),
    auth: text().notNull(),
    // When a carrying service last took a notification for it. The oldest goes when a sixth is added.
    lastUsedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex('push_devices_address_hash_unique').on(table.addressHash),
    index('push_devices_account_id_index').on(table.accountId),
  ],
);

/** A group that a person turned off, for all their devices. No row means on. */
export const pushChoices = pgTable(
  'push_choices',
  {
    id: id(),
    hoaId: bigint({ mode: 'number' })
      .notNull()
      .references(() => hoas.id),
    membershipId: bigint({ mode: 'number' })
      .notNull()
      .references(() => memberships.id),
    groupOff: text({ enum: PUSH_GROUPS }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex('push_choices_hoa_id_once').on(table.hoaId, table.membershipId, table.groupOff),
    hoaRowSecurity('push_choices_hoa_scope', table.hoaId),
  ],
);

/**
 * One row for a notification and a device, so that each device gets each
 * notification once (Decision 2). It is saved before the carrying service is
 * called. A row with no ending that is old was left by a server that stopped.
 */
export const pushSends = pgTable(
  'push_sends',
  {
    id: id(),
    hoaId: bigint({ mode: 'number' })
      .notNull()
      .references(() => hoas.id),
    notificationId: bigint({ mode: 'number' })
      .notNull()
      .references(() => notifications.id, { onDelete: 'cascade' }),
    deviceId: bigint({ mode: 'number' })
      .notNull()
      .references(() => pushDevices.id, { onDelete: 'cascade' }),
    startedAt: timestamp({ withTimezone: true }).notNull(),
    ending: text({ enum: PUSH_ENDINGS }),
  },
  (table) => [
    uniqueIndex('push_sends_hoa_id_once').on(table.hoaId, table.notificationId, table.deviceId),
    index('push_sends_device_id_index').on(table.deviceId),
    hoaRowSecurity('push_sends_hoa_scope', table.hoaId),
  ],
);
