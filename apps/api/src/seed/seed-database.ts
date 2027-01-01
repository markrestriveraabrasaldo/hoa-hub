import { PRODUCT_OWNER_AUDIT_ACTIONS } from '../auth/audit.js';
import {
  accountCredentials,
  accounts,
  auditEntries,
  hoas,
  lots,
  memberships,
  signInCodes,
  trustedBrowsers,
} from '../auth/auth.schema.js';
import { type Owner, runAcrossHoas } from '../auth/hoa-scope.js';
import { hashLinkToken } from '../auth/link-tokens.js';
import { CodeVault } from '../auth/one-time-codes.js';
import { hashPassword } from '../auth/password-hashing.js';
import type { Database } from '../database/database.js';
import type { FileStorage } from '../files/file-storage.js';
import { seedBilling } from './seed-billing.js';
import { seedAreas, seedGates, seedHoaArea } from './seed-gates.js';
import { seedPasses } from './seed-passes.js';
import { type PlanFile, seedMap } from './seed-map.js';
import {
  SEED_BROWSER,
  SEED_CODE_KEY,
  SEED_ESTATES,
  SEED_HOAS,
  SEED_PASSWORD,
  SEED_PRODUCT_OWNERS,
  SEED_VILLAGES,
  type SeedEstate,
  type SeedHoa,
  type SeedPerson,
} from './seed-data.js';

/** The seed was asked to run somewhere it must not. The message says why. */
export class SeedNotAllowedError extends Error {
  override readonly name = 'SeedNotAllowedError';
}

export interface SeedOptions {
  /** All of them, unless a test needs only some. */
  readonly hoas?: readonly SeedHoa[];
  /** Bills are for the months up to this moment. */
  readonly now?: Date;
  /** The app's own, to keep the key of the admins' sign-in codes under. */
  readonly authSecret: string;
}

export interface SeedSummary {
  readonly estates: number;
  readonly hoas: number;
  readonly lots: number;
  readonly accounts: number;
  readonly gates: number;
  readonly passes: number;
  readonly charges: number;
  readonly payments: number;
  readonly maps: number;
}

const YEAR = 365 * 24 * 60 * 60 * 1000;
const LOCAL_HOSTS: ReadonlySet<string> = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * Stops the seed unless the database is on this computer. The seeded accounts
 * share a public password, so they must never reach a database that other
 * people can sign in to.
 */
export function assertLocalDatabase(databaseUrl: string): void {
  const host = new URL(databaseUrl).hostname;
  if (!LOCAL_HOSTS.has(host)) {
    throw new SeedNotAllowedError(
      'The seed only runs against a database on this computer (localhost). ' +
        'Its accounts share a public password.',
    );
  }
}

/**
 * Fills an empty database with the made-up estates, HOAs, lots, accounts, gates,
 * bills, payments, maps and passes in `seed-data.ts`. Bills are for the months up to `now`. It adds
 * everything or nothing, and it refuses a database that already has an HOA or
 * an account.
 */
export async function seedDatabase(
  db: Database,
  files: FileStorage,
  { hoas: toAdd = SEED_HOAS, now = new Date(), authSecret }: SeedOptions,
): Promise<SeedSummary> {
  const passwordHash = await hashPassword(SEED_PASSWORD);
  const vault = new CodeVault(authSecret);

  const plans: PlanFile[] = [];
  const everythingAdded = await runAcrossHoas(db, async (tx) => {
    const [existingAccount] = await tx.select({ id: accounts.id }).from(accounts).limit(1);
    const [existingHoa] = await tx.select({ id: hoas.id }).from(hoas).limit(1);
    if (existingAccount !== undefined || existingHoa !== undefined) {
      throw new SeedNotAllowedError(
        'This database already has data. The seed only fills an empty database.',
      );
    }

    /** An admin or a Product Owner, whose code is set up already. */
    const addAdmin = async (who: SeedPerson, isProductOwner = false): Promise<number> => {
      const accountId = await addAccount(who, isProductOwner);
      await tx
        .insert(signInCodes)
        .values({ accountId, secret: vault.seal(SEED_CODE_KEY, accountId) });
      await tx.insert(trustedBrowsers).values({
        accountId,
        tokenHash: hashLinkToken(SEED_BROWSER),
        expiresAt: new Date(Date.now() + YEAR),
      });
      return accountId;
    };

    const addAccount = async (who: SeedPerson, isProductOwner = false): Promise<number> => {
      const [account] = await tx
        .insert(accounts)
        .values({ name: who.name, email: who.email, emailVerified: true, isProductOwner })
        .returning({ id: accounts.id });
      if (account === undefined) {
        throw new Error('The database did not return the new account.');
      }
      await tx.insert(accountCredentials).values({
        ownerAccountId: account.id,
        providerId: 'credential',
        providerAccountId: String(account.id),
        passwordHash,
      });
      return account.id;
    };

    /** Adds people who work for an HOA or an estate. Gives back the ids of their memberships, by name. */
    const addStaff = async (
      owner: Owner,
      role: 'hoa_admin' | 'estate_admin' | 'security',
      people: readonly SeedPerson[],
    ): Promise<Map<string, number>> => {
      const ids = new Map<string, number>();
      for (const who of people) {
        const accountId = await (role === 'security' ? addAccount(who) : addAdmin(who));
        const [membership] = await tx
          .insert(memberships)
          .values({ ...owner, accountId, role, status: 'active' })
          .returning({ id: memberships.id });
        ids.set(who.name, membership?.id ?? 0);
      }
      return ids;
    };

    const addEstate = async (estate: SeedEstate): Promise<void> => {
      const owner = { hoaId: null, estateId: seededAreas.estateIds.get(estate.name) ?? 0 };
      await addStaff(owner, 'estate_admin', estate.admins);
      const guardIds = await addStaff(owner, 'security', estate.security);
      await seedGates(tx, seededAreas, owner, estate.gates, guardIds);
    };

    const addHoa = async (
      hoa: SeedHoa,
    ): Promise<Omit<SeedSummary, 'estates' | 'hoas' | 'maps' | 'passes'>> => {
      const [created] = await tx.insert(hoas).values({ name: hoa.name }).returning({ id: hoas.id });
      if (created === undefined) {
        throw new Error('The database did not return the new HOA.');
      }
      const hoaId = created.id;
      const owner = { hoaId, estateId: null };
      const areaOf = await seedHoaArea(tx, seededAreas, hoaId, hoa);
      const createdLots = await tx
        .insert(lots)
        .values(hoa.lots.map((name) => ({ hoaId, name, areaId: areaOf(name) })))
        .returning({ id: lots.id, name: lots.name });
      const lotIdByName = new Map(createdLots.map((lot) => [lot.name, lot.id]));

      let adminId = 0;
      for (const admin of hoa.admins) {
        const accountId = await addAdmin(admin);
        adminId = accountId;
        await tx
          .insert(memberships)
          .values({ accountId, hoaId, role: 'hoa_admin', status: 'active' });
      }
      const guardIds = await addStaff(owner, 'security', hoa.security);
      await seedGates(tx, seededAreas, owner, hoa.gates, guardIds);
      const memberByName = new Map<string, { accountId: number; lotId: number }>();
      for (const member of hoa.members) {
        const lotId = lotIdByName.get(member.lot);
        if (lotId === undefined) {
          throw new Error(`Seed data names a lot that ${hoa.name} does not have: ${member.lot}`);
        }
        const accountId = await addAccount(member);
        memberByName.set(member.name, { accountId, lotId });
        await tx.insert(memberships).values({
          accountId,
          hoaId,
          role: 'hoa_member',
          status: member.status,
          lotId,
          residency: member.residency,
          // Before everything the seed adds, or they would not see it.
          ...(member.status === 'active' ? { joinedAt: new Date(now.getTime() - YEAR) } : {}),
        });
      }

      const seeded = { hoaId, adminId, lotIdByName, memberByName };
      const billed = await seedBilling(tx, seeded, hoa.billing, now);
      const plan = await seedMap(tx, seeded, hoa.map, now);
      if (plan !== undefined) {
        plans.push(plan);
      }

      return {
        ...billed,
        lots: createdLots.length,
        accounts: hoa.admins.length + hoa.security.length + hoa.members.length,
        gates: hoa.gates.length,
      };
    };

    const seededAreas = await seedAreas(tx, SEED_ESTATES, SEED_VILLAGES);
    const summary = {
      estates: 0,
      hoas: 0,
      lots: 0,
      accounts: 0,
      gates: 0,
      passes: 0,
      charges: 0,
      payments: 0,
      maps: 0,
    };
    for (const owner of SEED_PRODUCT_OWNERS) {
      const accountId = await addAdmin(owner, true);
      await tx.insert(auditEntries).values({
        action: PRODUCT_OWNER_AUDIT_ACTIONS.firstProductOwnerAdded,
        targetType: 'account',
        targetId: accountId,
      });
      summary.accounts += 1;
    }
    for (const hoa of toAdd) {
      const added = await addHoa(hoa);
      summary.hoas += 1;
      summary.maps += 1;
      summary.lots += added.lots;
      summary.accounts += added.accounts;
      summary.gates += added.gates;
      summary.charges += added.charges;
      summary.payments += added.payments;
    }
    for (const estate of SEED_ESTATES) {
      await addEstate(estate);
      summary.estates += 1;
      summary.accounts += estate.admins.length + estate.security.length;
      summary.gates += estate.gates.length;
    }
    summary.passes = await seedPasses(tx, now);
    return summary;
  });

  await Promise.all(plans.map(({ key, content }) => files.save(key, content, 'image/png')));
  return everythingAdded;
}
