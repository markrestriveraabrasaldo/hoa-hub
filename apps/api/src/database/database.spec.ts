import { Test, type TestingModule } from '@nestjs/testing';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppConfig, loadAppConfig } from '../config/app-config.js';
import { ConfigModule } from '../config/config.module.js';
import { LoggingModule } from '../logging/logging.module.js';
import { DatabaseModule } from './database.module.js';
import { DATABASE, type Database } from './database.js';

describe('DatabaseModule', () => {
  let moduleRef: TestingModule;
  let db: Database;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [ConfigModule, LoggingModule, DatabaseModule],
    }).compile();
    db = moduleRef.get<Database>(DATABASE);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it('connects to the test database, not the one used for local work', async () => {
    const result = await db.execute<{ name: string }>(sql`SELECT current_database() AS name`);

    expect(result.rows[0]?.name).toMatch(/_test$/);
  });

  it('has PostGIS, turned on by the first migration', async () => {
    const result = await db.execute<{ srid: number }>(
      sql`SELECT ST_SRID(ST_SetSRID(ST_MakePoint(121.0, 14.6), 4326)) AS srid`,
    );

    expect(result.rows[0]?.srid).toBe(4326);
  });

  it('records the migrations it has run', async () => {
    const result = await db.execute<{ count: string }>(
      sql`SELECT count(*) AS count FROM drizzle.__drizzle_migrations`,
    );

    expect(Number(result.rows[0]?.count)).toBeGreaterThanOrEqual(1);
  });

  it('starts with the ordinary database user that the app is meant to use', async () => {
    await expect(moduleRef.init()).resolves.toBeDefined();
  });
});

describe('DatabaseModule with a database user that skips row security', () => {
  it('refuses to start', async () => {
    const ordinary = loadAppConfig();
    // The local database's all-powerful user, from compose.yaml.
    const superuserUrl = new URL(ordinary.databaseUrl);
    superuserUrl.username = 'postgres';
    superuserUrl.password = 'postgres_local';
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule, LoggingModule, DatabaseModule],
    })
      .overrideProvider(AppConfig)
      .useValue(
        new AppConfig({
          port: ordinary.port,
          databaseUrl: superuserUrl.toString(),
          smtpUrl: ordinary.smtpUrl,
          mailFrom: ordinary.mailFrom,
          appUrl: ordinary.appUrl,
          authSecret: ordinary.authSecret,
          storage: ordinary.storage,
        }),
      )
      .compile();

    await expect(moduleRef.init()).rejects.toThrow('can bypass row security');
    await moduleRef.close();
  });
});
