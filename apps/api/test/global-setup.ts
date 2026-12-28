import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import type { TestProject } from 'vitest/node';
import { runMigrations } from '../src/database/run-migrations.js';

/**
 * Runs once before the tests: brings the test database up to the latest
 * migration. It refuses any database whose name does not end in `_test`, so a
 * wrong setting can never point the tests at real data.
 */
export default async function setup(project: TestProject): Promise<void> {
  const url = project.config.env['DATABASE_URL'];
  if (url === undefined) {
    throw new Error('vitest.config.ts must set DATABASE_URL for the tests.');
  }
  const name = new URL(url).pathname.slice(1);
  if (!name.endsWith('_test')) {
    throw new Error(`Tests only run against a database whose name ends in "_test", not "${name}".`);
  }

  const pool = new Pool({ connectionString: url });
  try {
    await runMigrations(drizzle({ client: pool, casing: 'snake_case' }));
  } finally {
    await pool.end();
  }
}
