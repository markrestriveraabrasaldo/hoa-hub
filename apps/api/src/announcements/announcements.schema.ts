import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  date,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { accounts, hoas } from '../auth/auth.schema.js';
import { createdAt, hoaRowSecurity, id } from '../database/columns.js';

/** Who sees a post. Admins of the HOA always see every post. */
export const AUDIENCES = ['everyone', 'residents'] as const;
export type Audience = (typeof AUDIENCES)[number];

export const TITLE_LENGTH = 100;
export const TEXT_LENGTH = 2000;

/**
 * What the HOA Admins of one HOA tell its people (add-announcements, Decision
 * 1). The audience and Important are set when a post goes out, and nothing
 * changes them afterwards.
 */
export const announcements = pgTable(
  'announcements',
  {
    id: id(),
    hoaId: bigint({ mode: 'number' })
      .notNull()
      .references(() => hoas.id),
    title: text().notNull(),
    // Plain text. It is never read as HTML (Decision 10).
    body: text().notNull(),
    audience: text({ enum: AUDIENCES }).notNull(),
    isImportant: boolean().notNull(),
    isPinned: boolean().notNull().default(false),
    // The last day it shows, in the HOA's time. Empty when it has no end.
    endsOn: date(),
    // When an admin ended it by hand.
    endedAt: timestamp({ withTimezone: true }),
    // Its photo in the file storage. Empty when it has none.
    photoKey: text(),
    authorAccountId: bigint({ mode: 'number' })
      .notNull()
      .references(() => accounts.id),
    // Made by the form, so that a post that is sent twice is saved once.
    requestKey: text().notNull(),
    createdAt: createdAt(),
    editedAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    check(
      'announcements_title_length',
      sql`char_length(${table.title}) BETWEEN 1 AND ${sql.raw(String(TITLE_LENGTH))}`,
    ),
    check(
      'announcements_body_length',
      sql`char_length(${table.body}) BETWEEN 1 AND ${sql.raw(String(TEXT_LENGTH))}`,
    ),
    check('announcements_audience_valid', sql`${table.audience} IN ('everyone', 'residents')`),
    uniqueIndex('announcements_request_key').on(
      table.hoaId,
      table.authorAccountId,
      table.requestKey,
    ),
    // One pinned post for each HOA (Decision 4).
    uniqueIndex('announcements_one_pinned')
      .on(table.hoaId)
      .where(sql`${table.isPinned}`),
    index('announcements_hoa_id_created_at_index').on(table.hoaId, table.createdAt),
    hoaRowSecurity('announcements_hoa_scope', table.hoaId),
  ],
);

/** Which person has had which post on their screen. Only a count of these ever leaves the server (Decision 7). */
export const announcementViews = pgTable(
  'announcement_views',
  {
    id: id(),
    hoaId: bigint({ mode: 'number' })
      .notNull()
      .references(() => hoas.id),
    announcementId: bigint({ mode: 'number' })
      .notNull()
      .references(() => announcements.id, { onDelete: 'cascade' }),
    accountId: bigint({ mode: 'number' })
      .notNull()
      .references(() => accounts.id),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex('announcement_views_once').on(table.announcementId, table.accountId),
    index('announcement_views_hoa_id_account_id_index').on(table.hoaId, table.accountId),
    hoaRowSecurity('announcement_views_hoa_scope', table.hoaId),
  ],
);

/**
 * Every photo that was put in the file storage for a post, so that one that no
 * post points to can be found and removed (Decision 5).
 */
export const announcementPhotos = pgTable(
  'announcement_photos',
  {
    id: id(),
    hoaId: bigint({ mode: 'number' })
      .notNull()
      .references(() => hoas.id),
    key: text().notNull().unique(),
    createdAt: createdAt(),
  },
  (table) => [
    index('announcement_photos_hoa_id_index').on(table.hoaId),
    hoaRowSecurity('announcement_photos_hoa_scope', table.hoaId),
  ],
);

/**
 * Wrong links that stop the emails, for each network address, and how long an
 * address is refused (Decision 13). It holds a hash, never the address.
 */
export const announcementLinkTries = pgTable(
  'announcement_link_tries',
  {
    id: id(),
    networkHash: text().notNull(),
    // Set on the try that went over the limit.
    refusedUntil: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [
    index('announcement_link_tries_network_hash_index').on(table.networkHash),
    index('announcement_link_tries_created_at_index').on(table.createdAt),
  ],
);
