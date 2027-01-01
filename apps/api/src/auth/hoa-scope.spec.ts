import { Test, type TestingModule } from '@nestjs/testing';
import { eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openTestDatabase } from '../../test/test-database.js';
import { FakeJobsModule } from '../../test/fake-jobs.module.js';
import { FakeEmailSender } from '../../test/fake-email-sender.js';
import { ConfigModule } from '../config/config.module.js';
import type { Database } from '../database/database.js';
import { DatabaseModule } from '../database/database.module.js';
import { ForbiddenError, NotFoundError } from '../errors/app-errors.js';
import { EmailSender } from '../email/email-sender.js';
import { EmailModule } from '../email/email.module.js';
import { LoggingModule } from '../logging/logging.module.js';
import { AuthModule } from './auth.module.js';
import { accounts, auditEntries, hoas, lots, memberships } from './auth.schema.js';
import type { Caller } from './caller.js';
import { HoaScope, runAcrossHoas, runInHoa } from './hoa-scope.js';

const testDatabase = openTestDatabase();
const { db } = testDatabase;

interface SeededHoa {
  readonly hoaId: number;
  readonly lotId: number;
  readonly membershipId: number;
}

/** One HOA with one lot and one active member on it. */
function createHoa(name: string, lotName: string, email: string): Promise<SeededHoa> {
  return testDatabase.across(async (tx) => {
    const [hoa] = await tx.insert(hoas).values({ name }).returning({ id: hoas.id });
    const hoaId = hoa?.id ?? 0;
    const [lot] = await tx
      .insert(lots)
      .values({ hoaId, name: 'Lot 14' })
      .returning({ id: lots.id });
    const [account] = await tx
      .insert(accounts)
      .values({ name: 'Ana Reyes', email })
      .returning({ id: accounts.id });
    const [membership] = await tx
      .insert(memberships)
      .values({
        accountId: account?.id ?? 0,
        hoaId,
        role: 'hoa_member',
        status: 'active',
        lotId: lot?.id ?? 0,
        residency: 'owner',
      })
      .returning({ id: memberships.id });
    return { hoaId, lotId: lot?.id ?? 0, membershipId: membership?.id ?? 0 };
  });
}

/** The caller the guard would build for the member that `createHoa` adds. */
function memberOf(hoa: SeededHoa): Caller {
  return {
    accountId: 1,
    isProductOwner: false,
    membership: {
      id: hoa.membershipId,
      hoaId: hoa.hoaId,
      hoaName: 'Greenfield Village',
      role: 'hoa_member',
      lotId: hoa.lotId,
      features: ['dues', 'gate_passes', 'map'],
    },
    estateMembership: undefined,
    activePlaces: 1,
    isAdminSomewhere: false,
  };
}

/** What the database said when it refused a statement. */
async function refusal(statement: Promise<unknown>): Promise<string> {
  try {
    await statement;
  } catch (error) {
    const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error;
    return cause instanceof Error ? cause.message : String(cause);
  }
  return 'not refused';
}

describe('HoaScope', () => {
  let moduleRef: TestingModule;
  let scope: HoaScope;
  let hoaA: SeededHoa;
  let hoaB: SeededHoa;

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
    scope = moduleRef.get(HoaScope);
  });

  beforeEach(async () => {
    await testDatabase.reset();
    hoaA = await createHoa('Greenfield Village', 'Lot 14', 'ana.reyes@hoa-hub.test');
    hoaB = await createHoa('WC Village 3', 'Lot 9', 'maria.lopez@hoa-hub.test');
  });

  afterAll(async () => {
    await moduleRef.close();
    await testDatabase.close();
  });

  /** An HOA A request for a membership by id, as an admin changing the id in the address would send. */
  function membershipAsHoaA(id: number): Promise<unknown> {
    return scope.run(hoaA.hoaId, (data) => data.get(memberships, id));
  }

  describe('looking a row up by id', () => {
    it('finds a row of the caller’s own HOA', async () => {
      const lot = await scope.run(hoaA.hoaId, (data) => data.get(lots, hoaA.lotId));

      expect(lot).toMatchObject({ id: hoaA.lotId, hoaId: hoaA.hoaId, name: 'Lot 14' });
    });

    it('answers "not found" for a lot of another HOA', async () => {
      const found = await scope.run(hoaA.hoaId, (data) => data.find(lots, hoaB.lotId));

      expect(found).toBeUndefined();
      await expect(
        scope.run(hoaA.hoaId, (data) => data.get(lots, hoaB.lotId)),
      ).rejects.toBeInstanceOf(NotFoundError);
    });

    it('answers "not found" for a member of another HOA, the same as for an id that does not exist', async () => {
      const otherHoa = await refusal(membershipAsHoaA(hoaB.membershipId));
      const noSuchId = await refusal(membershipAsHoaA(999_999));

      await expect(membershipAsHoaA(hoaB.membershipId)).rejects.toBeInstanceOf(NotFoundError);
      await expect(membershipAsHoaA(999_999)).rejects.toBeInstanceOf(NotFoundError);
      expect(otherHoa).toBe('Not found.');
      expect(otherHoa).toBe(noSuchId);
    });
  });

  describe('a query that forgets the HOA filter', () => {
    it('still sees only the caller’s HOA', async () => {
      const seen = await scope.run(hoaA.hoaId, async (data) => ({
        hoas: await data.tx.select({ id: hoas.id }).from(hoas),
        lots: await data.tx.select({ id: lots.id }).from(lots),
        memberships: await data.tx.select({ id: memberships.id }).from(memberships),
      }));

      expect(seen).toEqual({
        hoas: [{ id: hoaA.hoaId }],
        lots: [{ id: hoaA.lotId }],
        memberships: [{ id: hoaA.membershipId }],
      });
    });

    it('cannot change or delete a row of another HOA', async () => {
      const changed = await scope.run(hoaA.hoaId, async (data) => {
        const updated = await data.tx
          .update(memberships)
          .set({ status: 'removed' })
          .where(eq(memberships.id, hoaB.membershipId))
          .returning({ id: memberships.id });
        const deleted = await data.tx
          .delete(memberships)
          .where(eq(memberships.id, hoaB.membershipId))
          .returning({ id: memberships.id });
        return { updated, deleted };
      });

      expect(changed).toEqual({ updated: [], deleted: [] });
      const [untouched] = await testDatabase.across((tx) =>
        tx
          .select({ status: memberships.status })
          .from(memberships)
          .where(eq(memberships.id, hoaB.membershipId)),
      );
      expect(untouched).toEqual({ status: 'active' });
    });

    it('cannot add a row to another HOA, or move one there', async () => {
      const added = await refusal(
        scope.run(hoaA.hoaId, (data) =>
          data.tx.insert(lots).values({ hoaId: hoaB.hoaId, name: 'Lot 99' }),
        ),
      );
      const moved = await refusal(
        scope.run(hoaA.hoaId, (data) =>
          data.tx.update(lots).set({ hoaId: hoaB.hoaId }).where(eq(lots.id, hoaA.lotId)),
        ),
      );

      expect(added).toContain('row-level security policy for table "lots"');
      expect(moved).toContain('row-level security policy for table "lots"');
      await expect(testDatabase.across((tx) => tx.$count(lots))).resolves.toBe(2);
    });

    it('does not see an audit entry that belongs to no HOA', async () => {
      await testDatabase.across((tx) =>
        tx.insert(auditEntries).values([
          { hoaId: null, action: 'account_locked_out', targetType: 'account' },
          { hoaId: hoaA.hoaId, action: 'member_approved', targetType: 'membership' },
          { hoaId: hoaB.hoaId, action: 'member_approved', targetType: 'membership' },
        ]),
      );

      const seen = await scope.run(hoaA.hoaId, (data) =>
        data.tx.select({ hoaId: auditEntries.hoaId }).from(auditEntries),
      );

      expect(seen).toEqual([{ hoaId: hoaA.hoaId }]);
    });
  });

  describe('outside any scope', () => {
    it('sees no HOA-owned rows at all', async () => {
      await expect(db.$count(hoas)).resolves.toBe(0);
      await expect(db.$count(lots)).resolves.toBe(0);
      await expect(db.$count(memberships)).resolves.toBe(0);
    });

    it('cannot write to an HOA-owned table', async () => {
      const added = db.insert(lots).values({ hoaId: hoaA.hoaId, name: 'Lot 99' });

      expect(await refusal(added)).toContain('row-level security policy for table "lots"');
    });

    it('is where a connection returns to when a scope ends', async () => {
      // A pool of one connection, so each query is sure to reuse the one just scoped.
      const pool = new Pool({ ...testDatabase.pool.options, max: 1 });
      const single: Database = drizzle({ client: pool, casing: 'snake_case' });

      const inScope = await runInHoa(single, hoaA.hoaId, (data) => data.tx.$count(lots));
      const afterScope = await single.$count(lots);
      const across = await runAcrossHoas(single, (tx) => tx.$count(lots));
      const afterAcross = await single.$count(lots);
      await pool.end();

      expect({ inScope, afterScope, across, afterAcross }).toEqual({
        inScope: 1,
        afterScope: 0,
        across: 2,
        afterAcross: 0,
      });
    });
  });

  describe('working across HOAs', () => {
    it('sees every HOA', async () => {
      await expect(scope.runAcrossHoas((tx) => tx.$count(lots))).resolves.toBe(2);
    });
  });

  describe('opening the scope for a caller', () => {
    it('uses the HOA of the caller’s active membership', async () => {
      const seen = await scope.runFor(memberOf(hoaB), (data) =>
        data.tx.select({ id: lots.id }).from(lots),
      );

      expect(seen).toEqual([{ id: hoaB.lotId }]);
    });

    it('refuses a caller with no active membership, and a Product Owner', async () => {
      const pending: Caller = { ...memberOf(hoaA), membership: undefined };
      const productOwner: Caller = { ...pending, isProductOwner: true };

      for (const caller of [pending, productOwner]) {
        await expect(
          scope.runFor(caller, (data) => data.tx.select().from(lots)),
        ).rejects.toBeInstanceOf(ForbiddenError);
      }
    });
  });

  it('undoes everything when the work fails', async () => {
    const failed = scope.run(hoaA.hoaId, async (data) => {
      await data.tx.insert(lots).values({ hoaId: hoaA.hoaId, name: 'Lot 15' });
      throw new Error('stop here');
    });

    await expect(failed).rejects.toThrow('stop here');
    await expect(testDatabase.across((tx) => tx.$count(lots))).resolves.toBe(2);
  });

  it.each([0, -1, 1.5, Number.NaN])('refuses %s as an HOA id', async (bad) => {
    await expect(runInHoa(db, bad, () => Promise.resolve())).rejects.toThrow(
      'An HOA id is a positive whole number.',
    );
  });

  it('is on, and forced, for every table that belongs to an HOA', async () => {
    const result = await db.execute<{ name: string; enabled: boolean; forced: boolean }>(sql`
      SELECT c.relname AS name, c.relrowsecurity AS enabled, c.relforcerowsecurity AS forced
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relkind = 'r'
        AND (
          c.relname = 'hoas'
          OR EXISTS (
            SELECT 1 FROM pg_attribute a
            WHERE a.attrelid = c.oid AND a.attname = 'hoa_id' AND NOT a.attisdropped
          )
        )
      ORDER BY c.relname
    `);

    expect(result.rows).toEqual([
      { name: 'allocations', enabled: true, forced: true },
      { name: 'announcement_photos', enabled: true, forced: true },
      { name: 'announcement_places', enabled: true, forced: true },
      { name: 'announcement_views', enabled: true, forced: true },
      { name: 'announcements', enabled: true, forced: true },
      { name: 'audit_entries', enabled: true, forced: true },
      { name: 'charges', enabled: true, forced: true },
      { name: 'dues_settings', enabled: true, forced: true },
      { name: 'gate_coverages', enabled: true, forced: true },
      { name: 'gate_duties', enabled: true, forced: true },
      { name: 'gate_events', enabled: true, forced: true },
      { name: 'gates', enabled: true, forced: true },
      { name: 'guard_assignments', enabled: true, forced: true },
      { name: 'hoa_areas', enabled: true, forced: true },
      { name: 'hoa_contacts', enabled: true, forced: true },
      { name: 'hoa_features', enabled: true, forced: true },
      { name: 'hoas', enabled: true, forced: true },
      { name: 'id_checks', enabled: true, forced: true },
      { name: 'invites', enabled: true, forced: true },
      { name: 'logbook_entries', enabled: true, forced: true },
      { name: 'lot_dues_overrides', enabled: true, forced: true },
      { name: 'lot_pass_limits', enabled: true, forced: true },
      { name: 'lots', enabled: true, forced: true },
      { name: 'map_edit_locks', enabled: true, forced: true },
      { name: 'map_files', enabled: true, forced: true },
      { name: 'map_lots', enabled: true, forced: true },
      { name: 'map_places', enabled: true, forced: true },
      { name: 'map_roads', enabled: true, forced: true },
      { name: 'map_versions', enabled: true, forced: true },
      { name: 'memberships', enabled: true, forced: true },
      { name: 'notifications', enabled: true, forced: true },
      { name: 'pass_settings', enabled: true, forced: true },
      { name: 'passes', enabled: true, forced: true },
      { name: 'payment_emails', enabled: true, forced: true },
      { name: 'payments', enabled: true, forced: true },
      { name: 'plan_images', enabled: true, forced: true },
      { name: 'push_choices', enabled: true, forced: true },
      { name: 'push_sends', enabled: true, forced: true },
      { name: 'receipts', enabled: true, forced: true },
      { name: 'refund_requests', enabled: true, forced: true },
      { name: 'refunds', enabled: true, forced: true },
      { name: 'reversals', enabled: true, forced: true },
      { name: 'visits', enabled: true, forced: true },
    ]);
  });
});
