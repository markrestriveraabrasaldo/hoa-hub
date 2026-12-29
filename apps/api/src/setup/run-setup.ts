import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { loadAppConfig } from '../config/app-config.js';
import type { Database } from '../database/database.js';
import { runMigrations } from '../database/run-migrations.js';
import { AppLogger } from '../logging/app-logger.js';
import { addFirstProductOwner } from './first-product-owner.js';

// A hosted app runs this before each start (`pnpm --filter @hoa-hub/api run
// setup`). It brings the database up to date, then adds the first Product
// Owner if one is named and there is none yet. If it fails, the app must not
// start, so the error is left to stop the process.
const config = loadAppConfig();
const logger = new AppLogger();
const pool = new Pool({ connectionString: config.databaseUrl, max: 1 });

try {
  const db: Database = drizzle({ client: pool, casing: 'snake_case' });
  await runMigrations(db);
  logger.event('database_up_to_date');
  if (config.firstProductOwner !== undefined) {
    const result = await addFirstProductOwner(db, config.firstProductOwner);
    logger.event('first_product_owner', { result });
  }
} finally {
  await pool.end();
}
