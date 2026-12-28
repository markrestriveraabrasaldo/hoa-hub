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

  /** Stops the app at startup when the database cannot be reached (API-11). */
  async onModuleInit(): Promise<void> {
    try {
      await this.pool.query('SELECT 1');
    } catch (error) {
      throw new Error('Cannot reach the database. Is it running, and is DATABASE_URL right?', {
        cause: error,
      });
    }
  }

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}
