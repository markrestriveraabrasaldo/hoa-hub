import { type SQL, sql } from 'drizzle-orm';
import { bigint, type PgColumn, pgPolicy, timestamp } from 'drizzle-orm/pg-core';

/** Column definitions and the row security rule that every module's tables share. */

export const id = () => bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity();
export const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();
export const updatedAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();

/**
 * Row security: the database's own copy of the rule that one HOA never sees
 * another (design Decision 2). A transaction sees a row of an HOA-owned table
 * only if it named that HOA (`app.hoa_id`) or said it works across all HOAs
 * (`app.all_hoas`). `HoaScope` in `auth/hoa-scope.ts` is the only code that sets
 * either. With neither set, no row is visible and every write is refused.
 *
 * Every table with an `hoa_id` column needs this policy, and a migration that
 * forces row security on it. A test fails if a table has neither.
 */
export function hoaRowSecurity(name: string, hoaIdColumn: PgColumn) {
  return rowSecurity(name, sql`${ACROSS_ALL} OR ${isNamed(hoaIdColumn, 'app.hoa_id')}`);
}

/**
 * The same, for a table whose rows each belong to an HOA or to an estate
 * (add-gate-pass, Decision 3). Work for an estate names it in `app.estate_id`,
 * and then sees no HOA's rows, in this table or any other.
 */
export function ownerRowSecurity(name: string, hoaIdColumn: PgColumn, estateIdColumn: PgColumn) {
  return rowSecurity(
    name,
    sql`${ACROSS_ALL} OR ${isNamed(hoaIdColumn, 'app.hoa_id')} OR ${isNamed(estateIdColumn, 'app.estate_id')}`,
  );
}

const ACROSS_ALL = sql.raw(`current_setting('app.all_hoas', true) = 'on'`);

function isNamed(column: PgColumn, setting: 'app.hoa_id' | 'app.estate_id'): SQL {
  return sql`${column} = NULLIF(current_setting(${sql.raw(`'${setting}'`)}, true), '')::bigint`;
}

function rowSecurity(name: string, inScope: SQL) {
  return pgPolicy(name, {
    as: 'permissive',
    for: 'all',
    to: 'public',
    using: inScope,
    withCheck: inScope,
  });
}
