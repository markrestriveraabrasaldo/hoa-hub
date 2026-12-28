import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { loadAppConfig } from '../config/app-config.js';
import type { Database } from '../database/database.js';
import { assertLocalDatabase, seedDatabase, SeedNotAllowedError } from './seed-database.js';

// `pnpm db:seed` runs this file. It fills an empty local database with made-up data.
const config = loadAppConfig();
const pool = new Pool({ connectionString: config.databaseUrl });

try {
  assertLocalDatabase(config.databaseUrl);
  const db: Database = drizzle({ client: pool, casing: 'snake_case' });
  const added = await seedDatabase(db);
  process.stdout.write(
    `Seeded ${added.hoas} HOAs, ${added.lots} lots, ${added.accounts} accounts, ` +
      `${added.charges} bills and ${added.payments} payments. ` +
      'The README lists the sign-in details.\n',
  );
} catch (error) {
  if (!(error instanceof SeedNotAllowedError)) {
    throw error;
  }
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
