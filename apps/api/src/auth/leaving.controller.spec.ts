import { eq, gt } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAccount, signInCookie, TEST_PASSWORD } from '../../test/accounts.js';
import { createHoa, signedInAs, type TestHoa } from '../../test/hoas.js';
import { type Answer, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import {
  accountCredentials,
  accounts,
  auditEntries,
  invites,
  type MembershipRole,
  memberships,
  sessions,
} from './auth.schema.js';

interface Person {
  readonly accountId: number;
  readonly email: string;
  readonly cookie: string;
}

const testDatabase = openTestDatabase();
const { db } = testDatabase;

async function membershipOf({ accountId }: { accountId: number }) {
  const [row] = await testDatabase.across((tx) =>
    tx.select().from(memberships).where(eq(memberships.accountId, accountId)),
  );
  if (row === undefined) {
    throw new Error('This account has no membership.');
  }
  return row;
}

function trail() {
  return testDatabase.across((tx) =>
    tx.select().from(auditEntries).orderBy(auditEntries.createdAt, auditEntries.id),
  );
}

describe('leaving an HOA', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let westwood: TestHoa;
  let maria: Person;
  let pedro: Person;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    testApp.logged.length = 0;
    greenfield = await createHoa(testDatabase, 'Greenfield Homes', ['Lot 12']);
    westwood = await createHoa(testDatabase, 'Westwood HOA', ['Lot 1']);
    maria = await join('Maria Lim', 'hoa_admin');
    pedro = await join('Pedro Cruz', 'hoa_member');
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  function join(name: string, role: MembershipRole, hoa = greenfield): Promise<Person> {
    return signedInAs(testDatabase, testApp.auth, {
      name,
      role,
      hoaId: hoa.hoaId,
      ...(role === 'hoa_member' ? { lotId: hoa.lotIds[0] ?? 0 } : {}),
    });
  }

  async function act(
    action: 'remove' | 'erase',
    person: { accountId: number },
    cookie = maria.cookie,
  ): Promise<Answer> {
    const { id } = await membershipOf(person);
    return testApp.send('POST', `members/${String(id)}/${action}`, { cookie });
  }

  async function removedPeople(search = '') {
    const { body } = await testApp.send('GET', `members?group=removed&search=${search}`, {
      cookie: maria.cookie,
    });
    return body;
  }

  function signIn(email: string): Promise<Answer> {
    return testApp.send('POST', 'auth/sign-in', { body: { email, password: TEST_PASSWORD } });
  }

  describe('removing someone', () => {
    it('signs them out everywhere at once and stops them signing in, on the audit trail once', async () => {
      const laptop = (await signIn(pedro.email)).cookie;

      expect((await act('remove', pedro)).status).toBe(204);
      expect((await act('remove', pedro)).status).toBe(204);

      expect(await db.$count(sessions, eq(sessions.accountId, pedro.accountId))).toBe(0);
      // The page they still had open, on either device.
      for (const cookie of [pedro.cookie, laptop]) {
        expect(await testApp.send('GET', 'members/own', { cookie })).toMatchObject({
          status: 401,
          body: { code: 'not_signed_in' },
        });
      }
      expect(await signIn(pedro.email)).toMatchObject({
        status: 403,
        body: { code: 'access_ended' },
      });
      expect(await trail()).toMatchObject([
        {
          hoaId: greenfield.hoaId,
          actorAccountId: maria.accountId,
          action: 'member_removed',
          targetId: pedro.accountId,
          details: { role: 'hoa_member' },
        },
      ]);
    });

    it('keeps their name in the history, and signs nobody else out', async () => {
      const rico = await join('Rico Santos', 'security');

      await act('remove', pedro);

      expect(await removedPeople()).toMatchObject({
        total: 1,
        items: [{ name: 'Pedro Cruz', lotName: 'Lot 12', erased: false }],
      });
      const residents = await testApp.send('GET', 'members', { cookie: maria.cookie });
      expect(residents.body).toEqual({ items: [], total: 0 });
      expect((await testApp.send('GET', 'members/own', { cookie: rico.cookie })).status).toBe(200);
    });

    it('works for a guard and for another admin', async () => {
      const rico = await join('Rico Santos', 'security');
      const liza = await join('Liza Tan', 'hoa_admin');

      expect((await act('remove', rico)).status).toBe(204);
      expect((await act('remove', liza)).status).toBe(204);

      for (const { cookie } of [rico, liza]) {
        expect((await testApp.send('GET', 'members/own', { cookie })).status).toBe(401);
      }
    });

    it('keeps the last admin, whoever asks', async () => {
      const answer = await act('remove', maria);

      expect(answer).toMatchObject({ status: 409, body: { code: 'last_admin' } });
      expect(JSON.stringify(answer.body)).toContain('A Product Owner must appoint another admin');
      expect((await membershipOf(maria)).status).toBe('active');
      expect((await testApp.send('GET', 'members', { cookie: maria.cookie })).status).toBe(200);
    });

    it('leaves one admin when two remove each other at the same moment', async () => {
      const liza = await join('Liza Tan', 'hoa_admin');

      // Both are past their sign-in code.
      for (const { cookie } of [maria, liza]) {
        await testApp.send('GET', 'auth/me', { cookie });
      }

      const answers = await Promise.all([act('remove', liza), act('remove', maria, liza.cookie)]);

      const statuses = answers.map(({ status }) => status).toSorted((a, b) => a - b);
      expect(statuses).toEqual([204, 401]);
      const left = await testDatabase.across((tx) =>
        tx.$count(memberships, eq(memberships.status, 'active')),
      );
      // One of the two admins, and Pedro.
      expect(left).toBe(2);
    });

    it('is refused for a member and a guard', async () => {
      const rico = await join('Rico Santos', 'security');

      for (const { cookie } of [pedro, rico]) {
        expect((await act('remove', maria, cookie)).status).toBe(403);
        expect((await act('erase', maria, cookie)).status).toBe(403);
      }
      expect((await membershipOf(maria)).status).toBe('active');
    });

    it('finds nobody of another HOA', async () => {
      const ana = await join('Ana Westwood', 'hoa_member', westwood);

      expect((await act('remove', ana)).status).toBe(404);
      expect((await membershipOf(ana)).status).toBe('active');
      expect((await testApp.send('GET', 'members/own', { cookie: ana.cookie })).status).toBe(200);
    });
  });

  describe("erasing a removed person's details", () => {
    it('leaves a former resident of the lot, and none of the details', async () => {
      await db
        .update(accounts)
        .set({ phone: '09170000000' })
        .where(eq(accounts.id, pedro.accountId));
      await act('remove', pedro);

      expect((await act('erase', pedro)).status).toBe(204);
      expect((await act('erase', pedro)).status).toBe(204);

      expect(await removedPeople()).toMatchObject({
        items: [
          { name: 'Former resident', email: null, phone: null, lotName: 'Lot 12', erased: true },
        ],
      });
      expect(await removedPeople('pedro')).toMatchObject({ total: 0 });
      expect(await removedPeople('former 12')).toMatchObject({ total: 1 });
      const [row] = await db.select().from(accounts).where(eq(accounts.id, pedro.accountId));
      const stored = JSON.stringify([row, await trail(), testApp.logged]);
      expect(stored).not.toMatch(/pedro|cruz|09170000000/i);
      expect(
        await db.$count(accountCredentials, eq(accountCredentials.ownerAccountId, pedro.accountId)),
      ).toBe(0);
      expect((await trail()).map(({ action }) => action)).toEqual([
        'member_removed',
        'details_erased',
      ]);
    });

    it('takes the email out of the invites it came through as well', async () => {
      const rico = await join('Rico Santos', 'security');
      const invite = {
        hoaId: greenfield.hoaId,
        email: rico.email,
        role: 'security' as const,
        invitedByAccountId: maria.accountId,
        expiresAt: new Date(),
      };
      await testDatabase.across((tx) =>
        tx.insert(invites).values([
          { ...invite, tokenHash: 'used', acceptedAt: new Date() },
          { ...invite, tokenHash: 'open' },
        ]),
      );
      await act('remove', rico);

      expect((await act('erase', rico)).status).toBe(204);

      const left = await testDatabase.across((tx) => tx.select().from(invites));
      expect(left).toHaveLength(1);
      expect(left[0]?.email).toMatch(/@erased\.invalid$/);
    });

    it('is refused once the person is back or an admin has their request, and drops one nobody proved', async () => {
      await act('remove', pedro);
      const { id } = await membershipOf(pedro);
      const erase = () =>
        testApp.send('POST', `members/${String(id)}/erase`, { cookie: maria.cookie });
      const comeBack = (status: 'active' | 'pending') =>
        testDatabase.across(async (tx) => {
          await tx.delete(memberships).where(gt(memberships.id, id));
          await tx.insert(memberships).values({
            accountId: pedro.accountId,
            hoaId: greenfield.hoaId,
            role: 'hoa_member',
            status,
            lotId: greenfield.lotIds[0] ?? 0,
            residency: 'owner',
          });
        });

      for (const status of ['active', 'pending'] as const) {
        await comeBack(status);
        expect((await erase()).body).toMatchObject({ code: 'not_removed' });
        expect(await removedPeople()).toMatchObject({ items: [{ isBack: true }] });
      }

      await db
        .update(accounts)
        .set({ emailVerified: false })
        .where(eq(accounts.id, pedro.accountId));
      expect(await removedPeople()).toMatchObject({ items: [{ isBack: false }] });
      expect((await erase()).status).toBe(204);
      expect(await membershipOf(pedro)).toMatchObject({ status: 'removed' });
    });

    it('is refused while the person still belongs to the HOA', async () => {
      expect(await act('erase', pedro)).toMatchObject({
        status: 409,
        body: { code: 'not_removed' },
      });
      expect(
        (await testApp.send('GET', 'members/own', { cookie: pedro.cookie })).body,
      ).toMatchObject({ name: 'Pedro Cruz', email: pedro.email });
    });

    it('finds nobody of another HOA', async () => {
      const ana = await join('Ana Westwood', 'hoa_member', westwood);
      const admin = await join('Liza Tan', 'hoa_admin', westwood);
      await act('remove', ana, admin.cookie);

      expect((await act('erase', ana)).status).toBe(404);
      const [row] = await db.select().from(accounts).where(eq(accounts.id, ana.accountId));
      expect(row?.name).toBe('Ana Westwood');
    });

    it('can be done by a Product Owner, in the HOA the address names', async () => {
      const sam = await createAccount(testApp.auth, db, 'Sam Navarro', { productOwner: true });
      const cookie = await signInCookie(testApp.auth, sam.email);
      await act('remove', pedro);
      const { id } = await membershipOf(pedro);
      const erase = (hoa: TestHoa) =>
        testApp.send('POST', `hoas/${String(hoa.hoaId)}/members/${String(id)}/erase`, { cookie });

      expect((await erase(westwood)).status).toBe(404);
      expect((await erase(greenfield)).status).toBe(204);

      expect(await removedPeople()).toMatchObject({ items: [{ name: 'Former resident' }] });
      expect((await trail()).at(-1)).toMatchObject({
        hoaId: greenfield.hoaId,
        actorAccountId: sam.accountId,
        action: 'details_erased',
      });
    });
  });
});
