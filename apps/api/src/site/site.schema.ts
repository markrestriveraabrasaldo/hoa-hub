import { sql } from 'drizzle-orm';
import { bigint, check, index, jsonb, pgTable, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { accounts } from '../auth/auth.schema.js';
import { id, updatedAt } from '../database/columns.js';
import type { SiteContent } from './site-content.js';

/**
 * The words of the public pages: the home page, the privacy policy and the
 * terms (add-public-pages, Decision 1). The row without `published_at` is the
 * draft. The newest row with one is what everyone sees, and it never changes
 * again. The table belongs to no HOA, so it has no `hoa_id` and no row security.
 */
export const siteVersions = pgTable(
  'site_versions',
  {
    id: id(),
    content: jsonb().$type<SiteContent>().notNull(),
    // Who saved the draft last, and then who put it live.
    accountId: bigint({ mode: 'number' })
      .notNull()
      .references(() => accounts.id),
    publishedAt: timestamp({ withTimezone: true }),
    // From when the privacy policy and the terms count. Empty on the draft.
    policyAt: timestamp({ withTimezone: true }),
    updatedAt: updatedAt(),
  },
  (table) => [
    check(
      'site_versions_live_has_policy_date',
      sql`(${table.publishedAt} IS NULL) = (${table.policyAt} IS NULL)`,
    ),
    uniqueIndex('site_versions_one_draft')
      .on(sql`(true)`)
      .where(sql`${table.publishedAt} IS NULL`),
    index('site_versions_published_at_index').on(table.publishedAt),
    index('site_versions_account_id_index').on(table.accountId),
  ],
);
