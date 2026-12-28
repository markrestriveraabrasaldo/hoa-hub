import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAccount, TEST_PASSWORD, type TestAccount } from '../../test/accounts.js';
import { type Answer, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { accounts, hoas, lots, type MembershipRole, memberships, sessions } from './auth.schema.js';

const NEW_PASSWORD = 'another-made-up-password';
const SIGN_IN_AGAIN = { status: 401, body: { code: 'not_signed_in' } };

const testDatabase = openTestDatabase();
const { db } = testDatabase;

/** Moves the clock on by making every session older, as if nobody had used one since. */
async function ageSessions(interval: string): Promise<void> {
  await db.update(sessions).set({
    createdAt: sql`${sessions.createdAt} - ${interval}::interval`,
    updatedAt: sql`${sessions.updatedAt} - ${interval}::interval`,
    expiresAt: sql`${sessions.expiresAt} - ${interval}::interval`,
  });
}

describe('sessions', () => {
  let testApp: TestApp;
  let hoaId: number;
  let lotId: number;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    testApp.emails.sent.length = 0;
    testApp.logged.length = 0;
    ({ hoaId, lotId } = await testDatabase.across(async (tx) => {
      const [hoa] = await tx
        .insert(hoas)
        .values({ name: 'Greenfield Village' })
        .returning({ id: hoas.id });
      const [lot] = await tx
        .insert(lots)
        .values({ hoaId: hoa?.id ?? 0, name: 'Lot 14' })
        .returning({ id: lots.id });
      return { hoaId: hoa?.id ?? 0, lotId: lot?.id ?? 0 };
    }));
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  async function person(name: string, role: MembershipRole): Promise<TestAccount> {
    const account = await createAccount(testApp.auth, db, name);
    await testDatabase.across((tx) =>
      tx.insert(memberships).values({
        accountId: account.accountId,
        hoaId,
        role,
        status: 'active',
        ...(role === 'hoa_member' ? { lotId, residency: 'owner' as const } : {}),
      }),
    );
    return account;
  }

  function signIn(email: string, password: string = TEST_PASSWORD): Promise<Answer> {
    return testApp.send('POST', 'auth/sign-in', { body: { email, password } });
  }

  function me(cookie: string): Promise<Answer> {
    return testApp.send('GET', 'auth/me', { cookie });
  }

  function changePassword(
    cookie: string,
    currentPassword: string,
    newPassword: string = NEW_PASSWORD,
  ): Promise<Answer> {
    return testApp.send('POST', 'auth/password/change', {
      cookie,
      body: { currentPassword, newPassword },
    });
  }

  describe.each([
    ['member', 'hoa_member'],
    ['guard', 'security'],
  ] as const)('of a %s', (_, role) => {
    it('goes on after 10 days without a visit', async () => {
      const { email } = await person('Juan Cruz', role);
      const { cookie } = await signIn(email);

      await ageSessions('10 days');

      expect((await me(cookie)).status).toBe(200);
    });

    it('ends 30 days after the sign-in, however often it was used', async () => {
      const { email } = await person('Juan Cruz', role);
      const { cookie } = await signIn(email);
      await ageSessions('29 days 23 hours');
      expect((await me(cookie)).status).toBe(200);

      await ageSessions('2 hours');

      expect(await me(cookie)).toMatchObject(SIGN_IN_AGAIN);
    });
  });

  it('gives the cookie the same 30 days as the session', async () => {
    const { email } = await person('Juan Cruz', 'hoa_member');

    const { setCookie } = await signIn(email);

    expect(setCookie.find((value) => value.includes('session_token'))).toMatch(
      new RegExp(`; Max-Age=${String(30 * 24 * 60 * 60)}(;|$)`, 'i'),
    );
  });

  describe('of an HOA Admin', () => {
    it('ends after more than 12 hours without activity', async () => {
      const { accountId, email } = await person('Maria Lim', 'hoa_admin');
      const { cookie } = await signIn(email);

      await ageSessions('12 hours 1 minute');

      expect(await me(cookie)).toMatchObject(SIGN_IN_AGAIN);
      await expect(db.$count(sessions)).resolves.toBe(0);
      expect(testApp.logged).toContain(
        `{"event":"session_ended_idle","accountId":${String(accountId)}}`,
      );
    });

    it('goes on while the admin keeps using the app', async () => {
      const { email } = await person('Maria Lim', 'hoa_admin');
      const { cookie } = await signIn(email);

      for (let visit = 0; visit < 3; visit += 1) {
        await ageSessions('11 hours');
        expect((await me(cookie)).status).toBe(200);
      }
    });

    it('applies the admin limit to a member who was made an admin', async () => {
      const { accountId, email } = await person('Juan Cruz', 'hoa_member');
      const { cookie } = await signIn(email);
      await testDatabase.across((tx) =>
        tx
          .update(memberships)
          .set({ role: 'hoa_admin' })
          .where(eq(memberships.accountId, accountId)),
      );

      await ageSessions('13 hours');

      expect(await me(cookie)).toMatchObject(SIGN_IN_AGAIN);
    });
  });

  it('of a Product Owner ends after more than 12 hours without activity', async () => {
    const { email } = await createAccount(testApp.auth, db, 'Sam Navarro', { productOwner: true });
    const { cookie } = await signIn(email);
    await ageSessions('11 hours');
    expect((await me(cookie)).status).toBe(200);

    await ageSessions('12 hours 1 minute');

    expect(await me(cookie)).toMatchObject(SIGN_IN_AGAIN);
  });

  describe('when the password is changed', () => {
    it('end on the other devices and go on where it was changed', async () => {
      const { email } = await person('Juan Cruz', 'hoa_member');
      const other = await person('Rico Santos', 'security');
      const phone = await signIn(email);
      const laptop = await signIn(email);
      const guard = await signIn(other.email);

      const answer = await changePassword(phone.cookie, TEST_PASSWORD);

      expect(answer.status).toBe(204);
      expect((await me(phone.cookie)).status).toBe(200);
      expect(await me(laptop.cookie)).toMatchObject(SIGN_IN_AGAIN);
      expect((await me(guard.cookie)).status).toBe(200);
      expect((await signIn(email, TEST_PASSWORD)).status).toBe(401);
      expect((await signIn(email, NEW_PASSWORD)).status).toBe(204);
    });

    it('nothing changes if the current password is wrong', async () => {
      const { email } = await person('Juan Cruz', 'hoa_member');
      const phone = await signIn(email);
      const laptop = await signIn(email);

      const answer = await changePassword(phone.cookie, 'not-the-password');

      expect(answer).toMatchObject({
        status: 400,
        body: { code: 'wrong_current_password', message: 'That is not your current password.' },
      });
      expect((await me(laptop.cookie)).status).toBe(200);
      expect((await signIn(email, TEST_PASSWORD)).status).toBe(204);
    });

    it('wrong current passwords count towards the lockout', async () => {
      const { accountId, email } = await person('Juan Cruz', 'hoa_member');
      const { cookie } = await signIn(email);

      for (let tried = 0; tried < 5; tried += 1) {
        await changePassword(cookie, 'not-the-password');
      }

      expect((await changePassword(cookie, TEST_PASSWORD)).status).not.toBe(204);
      expect((await signIn(email, TEST_PASSWORD)).status).toBe(401);
      const [row] = await db
        .select({ lockedUntil: accounts.lockedUntil })
        .from(accounts)
        .where(eq(accounts.id, accountId));
      expect(row?.lockedUntil).not.toBeNull();
      expect(testApp.emails.sentTo(email)).toHaveLength(1);
    });

    it('the new password must follow the rules', async () => {
      const { email } = await person('Juan Cruz', 'hoa_member');
      const { cookie } = await signIn(email);

      const answer = await changePassword(cookie, TEST_PASSWORD, 'nine-char');

      expect(answer).toMatchObject({
        status: 400,
        body: { fields: [{ field: 'newPassword', message: 'Use at least 10 characters.' }] },
      });
      expect((await signIn(email, TEST_PASSWORD)).status).toBe(204);
    });

    it('needs a session', async () => {
      const answer = await testApp.send('POST', 'auth/password/change', {
        body: { currentPassword: TEST_PASSWORD, newPassword: NEW_PASSWORD },
      });

      expect(answer).toMatchObject(SIGN_IN_AGAIN);
    });
  });
});
