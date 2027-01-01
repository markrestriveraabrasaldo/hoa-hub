import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { loadAppConfig } from '../src/config/app-config.js';
import { runAcrossHoas, type Transaction } from '../src/auth/hoa-scope.js';
import type { Database } from '../src/database/database.js';

/** A connection to the test database for one test file. Call `close` in `afterAll`. */
export interface TestDatabase {
  readonly db: Database;
  readonly pool: Pool;
  /** Empties every table, so each test starts from nothing (TEST-9). */
  reset(): Promise<void>;
  /**
   * Runs test setup or a check in one transaction that can see every HOA.
   * Without it, row security hides HOA-owned rows and refuses writes to them.
   */
  across<T>(work: (tx: Transaction) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export function openTestDatabase(): TestDatabase {
  const url = loadAppConfig().databaseUrl;
  const name = new URL(url).pathname.slice(1);
  if (!name.endsWith('_test')) {
    throw new Error(`Tests only run against a database whose name ends in "_test", not "${name}".`);
  }

  const pool = new Pool({ connectionString: url });
  const db: Database = drizzle({ client: pool, casing: 'snake_case' });

  return {
    db,
    pool,
    async reset() {
      await db.execute(sql`
        TRUNCATE announcement_link_tries, site_versions, notifications, logbook_entries, wrong_scans, id_checks, gate_events, visits, passes, lot_pass_limits, pass_settings, sign_up_attempts, map_visitor_requests, audit_entries, gate_duties, guard_assignments, gate_coverages, gates, invites, memberships, lots, hoa_areas, areas, estates, hoas, sessions, sign_in_codes, backup_codes, trusted_browsers, link_tokens,
          account_credentials, accounts
        RESTART IDENTITY CASCADE
      `);
    },
    across(work) {
      return runAcrossHoas(db, work);
    },
    async close() {
      await pool.end();
    },
  };
}
