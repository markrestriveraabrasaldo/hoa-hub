import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { openTestDatabase } from '../../test/test-database.js';
import { accounts, hoas, lots, memberships } from './auth.schema.js';

const testDatabase = openTestDatabase();
const { db } = testDatabase;

beforeEach(async () => {
  await testDatabase.reset();
});

afterAll(async () => {
  await testDatabase.close();
});

type NewMembership = typeof memberships.$inferInsert;

async function createAccount(email: string): Promise<number> {
  const [row] = await db.insert(accounts).values({ name: 'Ana Reyes', email }).returning();
  if (row === undefined) {
    throw new Error('The account was not created.');
  }
  return row.id;
}

function createHoaWithLot(name: string): Promise<{ hoaId: number; lotId: number }> {
  return testDatabase.across(async (tx) => {
    const [hoa] = await tx.insert(hoas).values({ name }).returning();
    if (hoa === undefined) {
      throw new Error('The HOA was not created.');
    }
    const [lot] = await tx.insert(lots).values({ hoaId: hoa.id, name: 'Lot 14' }).returning();
    if (lot === undefined) {
      throw new Error('The lot was not created.');
    }
    return { hoaId: hoa.id, lotId: lot.id };
  });
}

/** Each insert is its own transaction, so one that fails leaves the earlier ones in place. */
async function addMembership(values: NewMembership): Promise<void> {
  await testDatabase.across((tx) => tx.insert(memberships).values(values));
}

function countMemberships(): Promise<number> {
  return testDatabase.across((tx) => tx.$count(memberships));
}

/** Runs a statement that must fail and gives back the name of the rule that stopped it. */
async function constraintThatRejects(statement: Promise<unknown>): Promise<string | undefined> {
  try {
    await statement;
  } catch (error) {
    const cause = error instanceof Error ? error.cause : undefined;
    return cause !== null && typeof cause === 'object' && 'constraint' in cause
      ? String(cause.constraint)
      : `no constraint named: ${String(error)}`;
  }
  return undefined;
}

describe('accounts', () => {
  it('holds one account per email', async () => {
    await createAccount('ana.reyes@hoa-hub.test');

    const rejectedBy = await constraintThatRejects(createAccount('ana.reyes@hoa-hub.test'));

    expect(rejectedBy).toBe('accounts_email_unique');
    await expect(db.$count(accounts)).resolves.toBe(1);
  });

  it('refuses an email that is not in lower case, so capitals cannot make a second account', async () => {
    const rejectedBy = await constraintThatRejects(createAccount('Ana.Reyes@hoa-hub.test'));

    expect(rejectedBy).toBe('accounts_email_lower_case');
  });

  it('refuses an empty name and a name over 100 characters', async () => {
    const tooLong = db
      .insert(accounts)
      .values({ name: 'x'.repeat(101), email: 'long.name@hoa-hub.test' });
    const empty = db.insert(accounts).values({ name: '', email: 'no.name@hoa-hub.test' });

    expect(await constraintThatRejects(tooLong)).toBe('accounts_name_length');
    expect(await constraintThatRejects(empty)).toBe('accounts_name_length');
  });
});

describe('memberships', () => {
  it('allows one membership per account in each HOA that has not been removed', async () => {
    const accountId = await createAccount('ana.reyes@hoa-hub.test');
    const first = await createHoaWithLot('Greenfield Village');
    const second = await createHoaWithLot('Riverside Homes');
    const member = { accountId, role: 'hoa_member', residency: 'owner' } as const;
    await addMembership({ ...member, ...first, status: 'active' });
    await addMembership({ ...member, ...second, status: 'pending' });

    const rejectedBy = await constraintThatRejects(
      addMembership({ ...member, ...first, status: 'pending' }),
    );

    expect(rejectedBy).toBe('memberships_one_per_account_and_hoa');
    await expect(countMemberships()).resolves.toBe(2);
  });

  it('allows a guard no more than one place', async () => {
    const accountId = await createAccount('rico.santos@hoa-hub.test');
    const first = await createHoaWithLot('Greenfield Village');
    const second = await createHoaWithLot('Riverside Homes');
    const guard = { accountId, role: 'security', status: 'active' } as const;
    await addMembership({ ...guard, hoaId: first.hoaId });

    const rejectedBy = await constraintThatRejects(
      addMembership({ ...guard, hoaId: second.hoaId }),
    );

    expect(rejectedBy).toBe('memberships_one_for_guards_and_estates');
  });

  it('allows a new membership once the earlier one is removed', async () => {
    const accountId = await createAccount('ana.reyes@hoa-hub.test');
    const { hoaId, lotId } = await createHoaWithLot('Greenfield Village');
    const member = { accountId, hoaId, role: 'hoa_member', lotId, residency: 'owner' } as const;
    await addMembership({ ...member, status: 'active' });
    await testDatabase.across((tx) =>
      tx.update(memberships).set({ status: 'removed' }).where(eq(memberships.accountId, accountId)),
    );

    await addMembership({ ...member, status: 'pending' });

    await expect(countMemberships()).resolves.toBe(2);
  });

  it('refuses a resident without a lot, and allows an admin without one', async () => {
    const residentId = await createAccount('ana.reyes@hoa-hub.test');
    const adminId = await createAccount('ben.cruz@hoa-hub.test');
    const { hoaId } = await createHoaWithLot('Greenfield Village');

    const rejectedBy = await constraintThatRejects(
      addMembership({ accountId: residentId, hoaId, role: 'hoa_member', status: 'pending' }),
    );
    await addMembership({ accountId: adminId, hoaId, role: 'hoa_admin', status: 'active' });

    expect(rejectedBy).toBe('memberships_member_has_lot');
    await expect(countMemberships()).resolves.toBe(1);
  });

  it('refuses a lot that belongs to another HOA', async () => {
    const accountId = await createAccount('ana.reyes@hoa-hub.test');
    const own = await createHoaWithLot('Greenfield Village');
    const other = await createHoaWithLot('Riverside Homes');

    const rejectedBy = await constraintThatRejects(
      addMembership({
        accountId,
        hoaId: own.hoaId,
        role: 'hoa_member',
        status: 'pending',
        lotId: other.lotId,
        residency: 'owner',
      }),
    );

    expect(rejectedBy).toBe('memberships_lot_in_same_hoa');
  });

  it('refuses a role or a status outside the lists in the design', async () => {
    const accountId = await createAccount('ana.reyes@hoa-hub.test');
    const { hoaId } = await createHoaWithLot('Greenfield Village');
    // Plain SQL, because the table definition will not accept these values.
    const insert = (role: string, status: string): Promise<unknown> =>
      testDatabase.across((tx) =>
        tx.execute(
          sql`INSERT INTO memberships (account_id, hoa_id, role, status)
              VALUES (${accountId}, ${hoaId}, ${role}, ${status})`,
        ),
      );

    expect(await constraintThatRejects(insert('product_owner', 'active'))).toBe(
      'memberships_role_valid',
    );
    expect(await constraintThatRejects(insert('security', 'locked'))).toBe(
      'memberships_status_valid',
    );
  });
});

describe('lots', () => {
  it('lets two HOAs each have a lot with the same name, but not one HOA twice', async () => {
    const first = await createHoaWithLot('Greenfield Village');
    await createHoaWithLot('Riverside Homes');

    const rejectedBy = await constraintThatRejects(
      testDatabase.across((tx) => tx.insert(lots).values({ hoaId: first.hoaId, name: 'Lot 14' })),
    );

    expect(rejectedBy).toBe('lots_hoa_id_name_unique');
    await expect(testDatabase.across((tx) => tx.$count(lots))).resolves.toBe(2);
  });
});
