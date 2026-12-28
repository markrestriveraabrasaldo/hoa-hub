import { Test, type TestingModule } from '@nestjs/testing';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openTestDatabase } from '../../test/test-database.js';
import { FakeJobsModule } from '../../test/fake-jobs.module.js';
import { FakeEmailSender } from '../../test/fake-email-sender.js';
import { AUTH, type Auth } from '../auth/auth.js';
import { AuthModule } from '../auth/auth.module.js';
import { accounts, hoas, lots, memberships } from '../auth/auth.schema.js';
import { ConfigModule } from '../config/config.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { EmailSender } from '../email/email-sender.js';
import { EmailModule } from '../email/email.module.js';
import { LoggingModule } from '../logging/logging.module.js';
import { SEED_PASSWORD } from './seed-data.js';
import { assertLocalDatabase, seedDatabase, SeedNotAllowedError } from './seed-database.js';

describe('seedDatabase', () => {
  const testDatabase = openTestDatabase();
  const { db } = testDatabase;
  let moduleRef: TestingModule;
  let auth: Auth;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule,
        LoggingModule,
        DatabaseModule,
        EmailModule,
        FakeJobsModule,
        AuthModule,
      ],
    })
      .overrideProvider(EmailSender)
      .useValue(new FakeEmailSender())
      .compile();
    auth = moduleRef.get<Auth>(AUTH);
  });

  beforeEach(async () => {
    await testDatabase.reset();
  });

  afterAll(async () => {
    await moduleRef.close();
    await testDatabase.close();
  });

  it('fills an empty database with two HOAs, their lots and an account for every role', async () => {
    const summary = await seedDatabase(db);

    expect(summary).toEqual({ hoas: 2, lots: 7, accounts: 11 });
    expect(await testDatabase.across((tx) => tx.$count(hoas))).toBe(2);
    expect(await testDatabase.across((tx) => tx.$count(lots))).toBe(7);
    expect(await db.$count(accounts)).toBe(11);
    expect(await db.$count(accounts, eq(accounts.isProductOwner, true))).toBe(1);

    const rows = await testDatabase.across((tx) =>
      tx
        .select({ hoa: hoas.name, role: memberships.role, status: memberships.status })
        .from(memberships)
        .innerJoin(hoas, eq(hoas.id, memberships.hoaId)),
    );
    const count = (hoa: string, role: string, status: string): number =>
      rows.filter((row) => row.hoa === hoa && row.role === role && row.status === status).length;
    for (const hoa of ['Greenfield Village', 'WC Village 3']) {
      expect(count(hoa, 'hoa_admin', 'active')).toBe(1);
      expect(count(hoa, 'security', 'active')).toBe(1);
      expect(count(hoa, 'hoa_member', 'active')).toBe(2);
      expect(count(hoa, 'hoa_member', 'pending')).toBe(1);
    }
  });

  it('puts every member on a lot of their own HOA', async () => {
    await seedDatabase(db);

    const members = await testDatabase.across((tx) =>
      tx
        .select({ memberHoa: memberships.hoaId, lotHoa: lots.hoaId })
        .from(memberships)
        .innerJoin(lots, eq(lots.id, memberships.lotId)),
    );

    expect(members).toHaveLength(6);
    for (const member of members) {
      expect(member.lotHoa).toBe(member.memberHoa);
    }
  });

  it('stores no phone number and only test-domain email addresses', async () => {
    await seedDatabase(db);

    const rows = await db.select({ email: accounts.email, phone: accounts.phone }).from(accounts);

    for (const row of rows) {
      expect(row.email).toMatch(/@hoa-hub\.test$/);
      expect(row.phone).toBeNull();
    }
  });

  it('creates accounts that can sign in with the seed password', async () => {
    await seedDatabase(db);

    const signedIn = await auth.api.signInEmail({
      body: { email: 'juan.cruz@hoa-hub.test', password: SEED_PASSWORD },
    });

    expect(signedIn.user.email).toBe('juan.cruz@hoa-hub.test');
    await expect(
      auth.api.signInEmail({
        body: { email: 'juan.cruz@hoa-hub.test', password: 'not-the-password' },
      }),
    ).rejects.toThrow('Invalid email or password');
  });

  it('refuses a database that already has data, and adds nothing', async () => {
    await seedDatabase(db);

    await expect(seedDatabase(db)).rejects.toBeInstanceOf(SeedNotAllowedError);
    expect(await db.$count(accounts)).toBe(11);
    expect(await testDatabase.across((tx) => tx.$count(hoas))).toBe(2);
  });
});

describe('assertLocalDatabase', () => {
  it('allows a database on this computer', () => {
    expect(() => {
      assertLocalDatabase('postgres://hoa_hub:pw@localhost:5432/hoa_hub');
    }).not.toThrow();
    expect(() => {
      assertLocalDatabase('postgres://hoa_hub:pw@127.0.0.1:5432/hoa_hub');
    }).not.toThrow();
  });

  it('refuses a database anywhere else, without repeating the address', () => {
    const url = 'postgres://hoa_hub:real-password@db.example.com:5432/hoa_hub';
    const refusal = (): string => {
      try {
        assertLocalDatabase(url);
      } catch (error) {
        return error instanceof SeedNotAllowedError ? error.message : 'a different error';
      }
      return 'no error';
    };

    expect(refusal()).toContain('only runs against a database on this computer');
    expect(refusal()).not.toContain('real-password');
    expect(refusal()).not.toContain('db.example.com');
  });
});
