import { Test, type TestingModule } from '@nestjs/testing';
import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TEST_AUTH_SECRET } from '../../test/accounts.js';
import { openTestDatabase } from '../../test/test-database.js';
import { FakeJobsModule } from '../../test/fake-jobs.module.js';
import { FakeFileStorage } from '../../test/fake-file-storage.js';
import { FakeEmailSender } from '../../test/fake-email-sender.js';
import { AUTH, type Auth } from '../auth/auth.js';
import { AuthModule } from '../auth/auth.module.js';
import { accounts, hoas, lots, memberships, signInCodes } from '../auth/auth.schema.js';
import { CodeVault } from '../auth/one-time-codes.js';
import { ConfigModule } from '../config/config.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { EmailSender } from '../email/email-sender.js';
import { EmailModule } from '../email/email.module.js';
import { gatesForLot } from '../gate-pass/gate-coverage.js';
import type { GateKind } from '../gate-pass/gate-pass.schema.js';
import { LoggingModule } from '../logging/logging.module.js';
import { asGeoJson } from '../map/geometry.js';
import { mapLots, mapPlaces, mapRoads, mapVersions, planImages } from '../map/map.schema.js';
import { allocations, charges, duesSettings, payments } from '../payments/payments.schema.js';
import { SEED_CODE_KEY, SEED_PASSWORD } from './seed-data.js';
import { assertLocalDatabase, seedDatabase, SeedNotAllowedError } from './seed-database.js';

describe('seedDatabase', () => {
  const testDatabase = openTestDatabase();
  const { db } = testDatabase;
  let moduleRef: TestingModule;
  let auth: Auth;
  let files: FakeFileStorage;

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
    files = new FakeFileStorage();
  });

  afterAll(async () => {
    await moduleRef.close();
    await testDatabase.close();
  });

  it('fills an empty database with an estate, five HOAs, their lots and an account for every role', async () => {
    const summary = await seedDatabase(db, files, { authSecret: TEST_AUTH_SECRET });

    expect(summary).toEqual({
      estates: 1,
      hoas: 5,
      lots: 2011,
      accounts: 22,
      gates: 6,
      passes: 3,
      charges: 2022,
      payments: 7,
      maps: 5,
    });
    expect(await testDatabase.across((tx) => tx.$count(hoas))).toBe(5);
    expect(await testDatabase.across((tx) => tx.$count(lots))).toBe(2011);
    expect(await db.$count(accounts)).toBe(22);
    expect(await db.$count(accounts, eq(accounts.isProductOwner, true))).toBe(1);

    const rows = await testDatabase.across((tx) =>
      tx
        .select({ hoa: hoas.name, role: memberships.role, status: memberships.status })
        .from(memberships)
        .innerJoin(hoas, eq(hoas.id, memberships.hoaId)),
    );
    const count = (hoa: string, role: string, status: string): number =>
      rows.filter((row) => row.hoa === hoa && row.role === role && row.status === status).length;
    for (const hoa of ['Greenfield Village', 'WC-3A']) {
      expect(count(hoa, 'hoa_admin', 'active')).toBe(1);
      expect(count(hoa, 'security', 'active')).toBe(1);
      expect(count(hoa, 'hoa_member', 'active')).toBe(2);
      expect(count(hoa, 'hoa_member', 'pending')).toBe(1);
    }
  });

  it('puts every member on a lot of their own HOA', async () => {
    await seedDatabase(db, files, { authSecret: TEST_AUTH_SECRET });

    const members = await testDatabase.across((tx) =>
      tx
        .select({ memberHoa: memberships.hoaId, lotHoa: lots.hoaId })
        .from(memberships)
        .innerJoin(lots, eq(lots.id, memberships.lotId)),
    );

    expect(members).toHaveLength(10);
    for (const member of members) {
      expect(member.lotHoa).toBe(member.memberHoa);
    }
  });

  it.each([
    [
      'Greenfield Village',
      'Phase 2, Lot 14',
      ['North Gate'],
      ['East Outer Gate', 'West Outer Gate'],
    ],
    [
      'Greenfield Village',
      'Phase 3, Lot 22',
      ['South Gate'],
      ['East Outer Gate', 'West Outer Gate'],
    ],
    ['WC-3A', 'Lot 9', ['WC Shared Gate'], ['East Outer Gate', 'West Outer Gate']],
    ['WC-3B', 'Lot 1', ['WC Shared Gate'], ['East Outer Gate', 'West Outer Gate']],
    ['WC-3C', 'Lot 1', ['WC Shared Gate'], ['East Outer Gate', 'West Outer Gate']],
    ['Two Thousand Lots Estate', 'Block 1, Lot 1', ['Main Gate'], []],
  ])('lets visitors of %s, %s in at its own gates', async (hoa, lot, village, outer) => {
    await seedDatabase(db, files, { authSecret: TEST_AUTH_SECRET });

    const found = await testDatabase.across(async (tx) => {
      const [row] = await tx
        .select({ id: lots.id })
        .from(lots)
        .innerJoin(hoas, eq(hoas.id, lots.hoaId))
        .where(and(eq(hoas.name, hoa), eq(lots.name, lot)));
      const names = async (kind: GateKind) =>
        (await gatesForLot(tx, row?.id ?? 0, kind)).map(({ name }) => name);
      return { village: await names('village'), outer: await names('outer') };
    });

    expect(found).toEqual({ village, outer });
  });

  it('stores no phone number and only test-domain email addresses', async () => {
    await seedDatabase(db, files, { authSecret: TEST_AUTH_SECRET });

    const rows = await db.select({ email: accounts.email, phone: accounts.phone }).from(accounts);

    for (const row of rows) {
      expect(row.email).toMatch(/@hoa-hub\.test$/);
      expect(row.phone).toBeNull();
    }
  });

  it('bills every lot for the last months, and pays some of it', async () => {
    // Already January in Manila, still December in UTC.
    await seedDatabase(db, files, {
      now: new Date('2026-12-31T17:00:00Z'),
      authSecret: TEST_AUTH_SECRET,
    });

    const bills = await testDatabase.across((tx) =>
      tx
        .select({
          lot: lots.name,
          month: charges.month,
          dueOn: charges.dueOn,
          amount: charges.amount,
          paid: sql<number>`coalesce(sum(${allocations.amount}), 0)::int`,
        })
        .from(charges)
        .innerJoin(lots, eq(lots.id, charges.lotId))
        .leftJoin(allocations, eq(allocations.chargeId, charges.id))
        .groupBy(charges.id, lots.name)
        .orderBy(charges.month),
    );
    const ofLot = (lot: string) =>
      bills
        .filter((bill) => bill.lot === lot)
        .map(({ month, dueOn, amount, paid }) => [month, dueOn, amount, paid]);

    expect(ofLot('Phase 2, Lot 14')).toEqual([
      ['2026-11-01', '2026-11-15', 150_000, 150_000],
      ['2026-12-01', '2026-12-15', 150_000, 150_000],
      ['2027-01-01', '2027-01-15', 150_000, 0],
    ]);
    // A custom amount, partly paid.
    expect(ofLot('Phase 3, Lot 22')).toEqual([
      ['2026-11-01', '2026-11-15', 200_000, 120_000],
      ['2026-12-01', '2026-12-15', 200_000, 0],
      ['2027-01-01', '2027-01-15', 200_000, 0],
    ]);
    expect(ofLot('Lot 9')).toEqual([
      ['2026-12-01', '2026-12-15', 80_000, 80_000],
      ['2027-01-01', '2027-01-15', 80_000, 0],
    ]);
    const statuses = await testDatabase.across((tx) =>
      tx
        .select({ hoaId: payments.hoaId, status: payments.status })
        .from(payments)
        .orderBy(payments.id),
    );
    expect(statuses.filter(({ status }) => status === 'pending')).toEqual([
      { hoaId: 1, status: 'pending' },
      { hoaId: 2, status: 'pending' },
    ]);
  });

  it('has only made-up payment references, and nothing that looks like an account number', async () => {
    await seedDatabase(db, files, { authSecret: TEST_AUTH_SECRET });

    const rows = await testDatabase.across((tx) =>
      tx.select({ reference: payments.referenceNumber }).from(payments),
    );
    const settings = await testDatabase.across((tx) =>
      tx.select({ details: duesSettings.paymentDetails }).from(duesSettings),
    );

    for (const { reference } of rows) {
      expect(reference).toMatch(/^(?:SAMPLE-\d{4}|CASH)$/);
    }
    expect(settings).toHaveLength(5);
    for (const { details } of settings) {
      expect(details).toMatch(/^Made-up details/);
      expect(details).not.toMatch(/\d{4}/);
    }
  });

  it('publishes a map for each HOA, with traced lots, a pin, places, roads and made-up plans', async () => {
    await seedDatabase(db, files, { authSecret: TEST_AUTH_SECRET });

    const versions = await testDatabase.across((tx) =>
      tx
        .select({
          hoaId: mapVersions.hoaId,
          status: mapVersions.status,
          number: mapVersions.number,
        })
        .from(mapVersions)
        .orderBy(mapVersions.hoaId),
    );
    expect(versions).toEqual([
      { hoaId: 1, status: 'published', number: 1 },
      { hoaId: 2, status: 'published', number: 1 },
      { hoaId: 3, status: 'published', number: 1 },
      { hoaId: 4, status: 'published', number: 1 },
      { hoaId: 5, status: 'published', number: 1 },
    ]);
    const greenfield = await testDatabase.across((tx) =>
      tx
        .select({ lot: mapLots.lotName, street: mapLots.street, shape: asGeoJson(mapLots.shape) })
        .from(mapLots)
        .where(eq(mapLots.hoaId, 1))
        .orderBy(mapLots.id),
    );
    expect(greenfield.map(({ lot, street, shape }) => [lot, street, shape.type])).toEqual([
      ['Phase 1, Lot 4', 'Acacia Street', 'Polygon'],
      ['Phase 2, Lot 14', 'Acacia Street', 'Polygon'],
      ['Phase 3, Lot 22', 'Narra Street', 'Polygon'],
      ['Phase 3, Lot 31', 'Narra Street', 'Point'],
    ]);
    for (const hoaId of [1, 2, 3, 4, 5]) {
      const counts = await testDatabase.across(async (tx) => ({
        places: await tx.$count(mapPlaces, eq(mapPlaces.hoaId, hoaId)),
        mainGates: await tx.$count(
          mapPlaces,
          and(eq(mapPlaces.hoaId, hoaId), eq(mapPlaces.isMainGate, true)),
        ),
        roads: await tx.$count(mapRoads, eq(mapRoads.hoaId, hoaId)),
      }));
      expect(counts.places).toBeGreaterThan(0);
      expect(counts.mainGates).toBe(1);
      expect(counts.roads).toBeGreaterThan(0);
    }
    const plans = await testDatabase.across((tx) =>
      tx.select({ fileKey: planImages.fileKey }).from(planImages),
    );
    expect(plans.map(({ fileKey }) => files.files.get(fileKey)?.type)).toEqual([
      'image/png',
      'image/png',
    ]);
  });

  it('draws lots that are valid shapes and never overlap', async () => {
    await seedDatabase(db, files, { authSecret: TEST_AUTH_SECRET });

    const [found] = await testDatabase.across((tx) =>
      tx
        .select({
          crossing: sql<number>`count(*) FILTER (WHERE NOT ST_IsValid(${mapLots.shape}))::int`,
          overlapping: sql<number>`(
            SELECT count(*)::int FROM map_lots one JOIN map_lots other
            ON one.version_id = other.version_id AND one.id < other.id
            AND ST_Overlaps(one.shape, other.shape)
            AND ST_Area(ST_Intersection(one.shape, other.shape)::geography) > 0.1)`,
        })
        .from(mapLots),
    );

    expect(found).toEqual({ crossing: 0, overlapping: 0 });
  });

  it('sets up a sign-in code for the admins and the Product Owner, and for nobody else', async () => {
    await seedDatabase(db, files, { authSecret: TEST_AUTH_SECRET });
    const people = await db
      .select({ email: accounts.email, accountId: accounts.id, secret: signInCodes.secret })
      .from(signInCodes)
      .innerJoin(accounts, eq(accounts.id, signInCodes.accountId));

    expect(people.map(({ email }) => email)).toContain('sam.navarro@hoa-hub.test');
    expect(people.map(({ email }) => email)).not.toContain('juan.cruz@hoa-hub.test');
    const vault = new CodeVault(TEST_AUTH_SECRET);
    for (const { secret, accountId } of people) {
      expect(vault.open(secret ?? '', accountId)).toBe(SEED_CODE_KEY);
    }
  });

  it('creates accounts that can sign in with the seed password', async () => {
    await seedDatabase(db, files, { authSecret: TEST_AUTH_SECRET });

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
    await seedDatabase(db, files, { authSecret: TEST_AUTH_SECRET });

    await expect(seedDatabase(db, files, { authSecret: TEST_AUTH_SECRET })).rejects.toBeInstanceOf(
      SeedNotAllowedError,
    );
    expect(await db.$count(accounts)).toBe(22);
    expect(await testDatabase.across((tx) => tx.$count(hoas))).toBe(5);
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
