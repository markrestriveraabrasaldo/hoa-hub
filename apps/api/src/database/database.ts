import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

/** The Drizzle database. Use the SQL-style builder on it, not `db.query` (DB-8). */
export type Database = NodePgDatabase;

/** Injection token: `@Inject(DATABASE) private readonly db: Database`. */
export const DATABASE = Symbol('DATABASE');
