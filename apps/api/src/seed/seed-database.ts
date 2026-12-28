import {
  accountCredentials,
  accounts,
  areas,
  hoaAreas,
  hoas,
  lots,
  memberships,
} from '../auth/auth.schema.js';
import { runAcrossHoas } from '../auth/hoa-scope.js';
import { hashPassword } from '../auth/password-hashing.js';
import type { Database } from '../database/database.js';
import type { FileStorage } from '../files/file-storage.js';
import { seedBilling } from './seed-billing.js';
import { type PlanFile, seedMap } from './seed-map.js';
import {
  SEED_HOAS,
  SEED_PASSWORD,
  SEED_PRODUCT_OWNERS,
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
}

export interface SeedSummary {
  readonly hoas: number;
  readonly lots: number;
  readonly accounts: number;
  readonly charges: number;
  readonly payments: number;
  readonly maps: number;
}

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
 * Fills an empty database with the made-up HOAs, lots, accounts, bills,
 * payments and maps in `seed-data.ts`. Bills are for the months up to `now`. It adds
 * everything or nothing, and it refuses a database that already has an HOA or
 * an account.
 */
export async function seedDatabase(
  db: Database,
  files: FileStorage,
  { hoas: toAdd = SEED_HOAS, now = new Date() }: SeedOptions = {},
): Promise<SeedSummary> {
  const passwordHash = await hashPassword(SEED_PASSWORD);

  const plans: PlanFile[] = [];
  const everythingAdded = await runAcrossHoas(db, async (tx) => {
    const [existingAccount] = await tx.select({ id: accounts.id }).from(accounts).limit(1);
    const [existingHoa] = await tx.select({ id: hoas.id }).from(hoas).limit(1);
    if (existingAccount !== undefined || existingHoa !== undefined) {
      throw new SeedNotAllowedError(
        'This database already has data. The seed only fills an empty database.',
      );
    }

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

    const addHoa = async (hoa: SeedHoa): Promise<Omit<SeedSummary, 'hoas' | 'maps'>> => {
      const [created] = await tx.insert(hoas).values({ name: hoa.name }).returning({ id: hoas.id });
      if (created === undefined) {
        throw new Error('The database did not return the new HOA.');
      }
      const hoaId = created.id;
      // Each HOA owns one village with its own name.
      const [village] = await tx
        .insert(areas)
        .values({ kind: 'village', name: hoa.name })
        .returning({ id: areas.id });
      if (village === undefined) {
        throw new Error('The database did not return the new village.');
      }
      await tx.insert(hoaAreas).values({ hoaId, areaId: village.id });
      const createdLots = await tx
        .insert(lots)
        .values(hoa.lots.map((name) => ({ hoaId, name, areaId: village.id })))
        .returning({ id: lots.id, name: lots.name });
      const lotIdByName = new Map(createdLots.map((lot) => [lot.name, lot.id]));

      let adminId = 0;
      for (const admin of hoa.admins) {
        const accountId = await addAccount(admin);
        adminId = accountId;
        await tx
          .insert(memberships)
          .values({ accountId, hoaId, role: 'hoa_admin', status: 'active' });
      }
      for (const guard of hoa.security) {
        const accountId = await addAccount(guard);
        await tx
          .insert(memberships)
          .values({ accountId, hoaId, role: 'security', status: 'active' });
      }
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
      };
    };

    const summary = { hoas: 0, lots: 0, accounts: 0, charges: 0, payments: 0, maps: 0 };
    for (const owner of SEED_PRODUCT_OWNERS) {
      await addAccount(owner, true);
      summary.accounts += 1;
    }
    for (const hoa of toAdd) {
      const added = await addHoa(hoa);
      summary.hoas += 1;
      summary.maps += 1;
      summary.lots += added.lots;
      summary.accounts += added.accounts;
      summary.charges += added.charges;
      summary.payments += added.payments;
    }
    return summary;
  });

  await Promise.all(plans.map(({ key, content }) => files.save(key, content, 'image/png')));
  return everythingAdded;
}
