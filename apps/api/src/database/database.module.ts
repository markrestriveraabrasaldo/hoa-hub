import { Global, Module, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { AppConfig } from '../config/app-config.js';
import { AppLogger } from '../logging/app-logger.js';
import { DATABASE, type Database } from './database.js';

/** One connection pool and one Drizzle database for the whole backend. */
@Global()
@Module({
  providers: [
    {
      provide: Pool,
      inject: [AppConfig, AppLogger],
      useFactory: (config: AppConfig, logger: AppLogger): Pool => {
        const pool = new Pool({ connectionString: config.databaseUrl });
        // Without a listener, a dropped idle connection would stop the app.
        pool.on('error', (error) => {
          logger.error('database_idle_connection_failed', error);
        });
        return pool;
      },
    },
    {
      provide: DATABASE,
      inject: [Pool],
      // Property names are camelCase in code and snake_case in the database (DB-3).
      useFactory: (pool: Pool): Database => drizzle({ client: pool, casing: 'snake_case' }),
    },
  ],
  exports: [DATABASE],
})
export class DatabaseModule implements OnModuleInit, OnApplicationShutdown {
  constructor(private readonly pool: Pool) {}

  /**
   * Stops the app at startup when the database cannot be reached (API-11), or
   * when the database user is one that row security does not apply to. Such a
   * user would see every HOA's rows, with nothing to show that the second
   * layer of HOA isolation was off (add-auth, design Decision 2).
   */
  async onModuleInit(): Promise<void> {
    let skipsRowSecurity: boolean;
    try {
      const result = await this.pool.query<{ skips: boolean }>(
        'SELECT rolsuper OR rolbypassrls AS skips FROM pg_roles WHERE rolname = current_user',
      );
      skipsRowSecurity = result.rows[0]?.skips ?? true;
    } catch (error) {
      throw new Error('Cannot reach the database. Is it running, and is DATABASE_URL right?', {
        cause: error,
      });
    }
    if (skipsRowSecurity) {
      throw new Error(
        'The database user in DATABASE_URL is a superuser or can bypass row security. ' +
          'Connect as an ordinary user that owns the tables.',
      );
    }
  }

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}
