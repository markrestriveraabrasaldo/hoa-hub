import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { loadAppConfig } from '../config/app-config.js';
import type { Database } from '../database/database.js';
import { S3FileStorage } from '../files/s3-file-storage.js';
import { assertLocalDatabase, seedDatabase, SeedNotAllowedError } from './seed-database.js';

// `pnpm db:seed` runs this file. It fills an empty local database with made-up data.
const config = loadAppConfig();
const pool = new Pool({ connectionString: config.databaseUrl });

try {
  assertLocalDatabase(config.databaseUrl);
  const db: Database = drizzle({ client: pool, casing: 'snake_case' });
  const added = await seedDatabase(db, new S3FileStorage(config), {
    authSecret: config.authSecret,
  });
  process.stdout.write(
    `Seeded ${added.estates} estate, ${added.hoas} HOAs, ${added.lots} lots, ` +
      `${added.accounts} accounts, ${added.gates} gates, ${added.charges} bills, ${added.payments} payments, ${added.maps} maps and ${added.passes} passes. ` +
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
