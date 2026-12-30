import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAccount, TEST_PASSWORD, type TestAccount } from '../../test/accounts.js';
import { type Answer, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import {
  accountCredentials,
  accounts,
  auditEntries,
  hoas,
  linkTokens,
  memberships,
  sessions,
  trustedBrowsers,
} from './auth.schema.js';

const NEW_PASSWORD = 'another-made-up-password';
const LINK_NOT_VALID = {
  status: 400,
  body: {
    code: 'link_not_valid',
    message: 'This link has expired or was already used. Ask for a new one.',
  },
};

const testDatabase = openTestDatabase();
const { db } = testDatabase;

/** Moves the clock on by making every link older. */
async function ageLinks(interval: string): Promise<void> {
  await db.update(linkTokens).set({
    createdAt: sql`${linkTokens.createdAt} - ${interval}::interval`,
    expiresAt: sql`${linkTokens.expiresAt} - ${interval}::interval`,
  });
}

function sessionsOf(accountId: number): Promise<number> {
  return db.$count(sessions, eq(sessions.accountId, accountId));
}

describe('resetting a forgotten password', () => {
  let testApp: TestApp;
  let ana: TestAccount;
  let hoaId: number;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    testApp.emails.sent.length = 0;
    testApp.emails.comeBack();
    testApp.logged.length = 0;
    ana = await createAccount(testApp.auth, db, 'Ana Reyes');
    hoaId = await testDatabase.across(async (tx) => {
      const [hoa] = await tx
        .insert(hoas)
        .values({ name: 'Greenfield Village' })
        .returning({ id: hoas.id });
      const id = hoa?.id ?? 0;
      await tx
        .insert(memberships)
        .values({ accountId: ana.accountId, hoaId: id, role: 'security', status: 'active' });
      return id;
    });
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  function requestLink(email: string): Promise<Answer> {
    return testApp.send('POST', 'auth/password-reset/request', { body: { email } });
  }

  function reset(token: string, password = NEW_PASSWORD, cookie?: string): Promise<Answer> {
    return testApp.send('POST', 'auth/password-reset', {
      body: { token, password },
      ...(cookie === undefined ? {} : { cookie }),
    });
  }

  function check(token: string): Promise<Answer> {
    return testApp.send('POST', 'auth/password-reset/check', { body: { token } });
  }

  function signIn(email: string, password: string): Promise<Answer> {
    return testApp.send('POST', 'auth/sign-in', { body: { email, password } });
  }

  /** The email goes out after the answer, so wait until the log says how it ended. */
  async function outcomeLogged(event: string, times = 1): Promise<void> {
    await vi.waitFor(() => {
      expect(testApp.logged.filter((line) => line.includes(`"${event}"`))).toHaveLength(times);
    });
  }

  /** Asks for a link and gives back the token in the email. */
  async function linkFor(email: string): Promise<string> {
    const before = testApp.emails.sentTo(email).length;
    await requestLink(email);
    await vi.waitFor(() => {
      expect(testApp.emails.sentTo(email)).toHaveLength(before + 1);
    });
    const text = testApp.emails.sentTo(email).at(-1)?.text ?? '';
    const token = /http:\/\/localhost:5173\/reset-password#token=([\w-]+)/.exec(text)?.[1];
    if (token === undefined) {
      throw new Error('The email holds no reset link.');
    }
    return token;
  }

  /** Ana's old password still works and the new one does not. */
  async function expectUnchanged(): Promise<void> {
    expect((await signIn(ana.email, NEW_PASSWORD)).status).toBe(401);
    expect((await signIn(ana.email, TEST_PASSWORD)).status).toBe(204);
  }

  describe('with a valid link', () => {
    it('changes the password: the new one signs in and the old one does not', async () => {
      const token = await linkFor(ana.email);

      const answer = await reset(token);

      expect(answer.status).toBe(204);
      // An admin is asked for their sign-in code on every browser again.
      expect(await testDatabase.db.$count(trustedBrowsers)).toBe(0);
      expect((await signIn(ana.email, TEST_PASSWORD)).status).toBe(401);
      expect((await signIn(ana.email, NEW_PASSWORD)).status).toBe(204);
    });

    it('ends every other session of the account, and nobody else is signed out', async () => {
      const ben = await createAccount(testApp.auth, db, 'Ben Santos');
      const phone = await signIn(ana.email, TEST_PASSWORD);
      const laptop = await signIn(ana.email, TEST_PASSWORD);
      await signIn(ben.email, TEST_PASSWORD);

      await reset(await linkFor(ana.email));

      await expect(sessionsOf(ana.accountId)).resolves.toBe(0);
      await expect(sessionsOf(ben.accountId)).resolves.toBe(1);
      for (const { cookie } of [phone, laptop]) {
        expect((await testApp.send('GET', 'auth/me', { cookie })).status).toBe(401);
      }
    });

    it("records the reset in the HOA's audit trail", async () => {
      await reset(await linkFor(ana.email));

      const trail = await testDatabase.across((tx) => tx.select().from(auditEntries));
      expect(trail).toHaveLength(1);
      expect(trail[0]).toMatchObject({
        hoaId,
        actorAccountId: ana.accountId,
        action: 'password_reset',
        targetType: 'account',
        targetId: ana.accountId,
        details: {},
      });
    });

    it('works just before the hour is over', async () => {
      const token = await linkFor(ana.email);
      await ageLinks('59 minutes');

      expect((await reset(token)).status).toBe(204);
    });

    it('lifts a lockout, so the owner can sign in at once', async () => {
      for (let tried = 0; tried < 5; tried += 1) {
        await signIn(ana.email, 'not-the-password');
      }
      expect((await signIn(ana.email, TEST_PASSWORD)).status).toBe(401);

      await reset(await linkFor(ana.email));

      expect((await signIn(ana.email, NEW_PASSWORD)).status).toBe(204);
    });

    it('does not verify an email that was not verified', async () => {
      const ben = await createAccount(testApp.auth, db, 'Ben Santos', { verified: false });

      await reset(await linkFor(ben.email));

      expect(await signIn(ben.email, NEW_PASSWORD)).toMatchObject({
        status: 403,
        body: { code: 'email_not_verified' },
      });
    });
  });

  describe('checking a link when it is opened', () => {
    it('says that a working link works, and does not use it up', async () => {
      const token = await linkFor(ana.email);

      expect((await check(token)).status).toBe(204);
      expect((await check(token)).status).toBe(204);
      expect((await reset(token)).status).toBe(204);
    });

    it('refuses a link that was used, has expired or was changed', async () => {
      const used = await linkFor(ana.email);
      await reset(used);
      expect(await check(used)).toMatchObject(LINK_NOT_VALID);

      const expired = await linkFor(ana.email);
      expect(await check(`${expired}x`)).toMatchObject(LINK_NOT_VALID);
      await ageLinks('61 minutes');
      expect(await check(expired)).toMatchObject(LINK_NOT_VALID);
    });
  });

  describe('with a new password that breaks the rules', () => {
    it.each([
      ['nine-char', 'Use at least 10 characters.'],
      ['password123456', 'That password is too common. Choose one that is harder to guess.'],
    ])('refuses "%s", and the link still works afterwards', async (password, message) => {
      const token = await linkFor(ana.email);

      const answer = await reset(token, password);

      expect(answer).toMatchObject({
        status: 400,
        body: { code: 'invalid_input', fields: [{ field: 'password', message }] },
      });
      expect((await signIn(ana.email, TEST_PASSWORD)).status).toBe(204);
      expect((await reset(token)).status).toBe(204);
    });
  });

  describe('when the request is for an unknown email', () => {
    it('answers exactly as it does for a real account, and sends nothing', async () => {
      const real = await requestLink(ana.email);
      const unknown = await requestLink('nobody@hoa-hub.test');
      await outcomeLogged('password_reset_email_sent');

      expect(unknown).toEqual(real);
      expect(unknown.status).toBe(204);
      expect(testApp.emails.sent.map((message) => message.to)).toEqual([ana.email]);
    });

    it('answers the same when the email service is down, and the person can ask again at once', async () => {
      testApp.emails.goDown();

      expect(await requestLink(ana.email)).toEqual(await requestLink('nobody@hoa-hub.test'));
      await outcomeLogged('password_reset_email_not_sent');
      testApp.emails.comeBack();

      expect((await reset(await linkFor(ana.email))).status).toBe(204);
    });

    it('answers the same within a minute of the last request, and sends one email only', async () => {
      await linkFor(ana.email);

      const again = await requestLink(ana.email);
      await outcomeLogged('password_reset_email_skipped');

      expect(again.status).toBe(204);
      expect(testApp.emails.sentTo(ana.email)).toHaveLength(1);
    });
  });

  describe('with a link that does not work', () => {
    it('rejects a link after one hour', async () => {
      const token = await linkFor(ana.email);
      await ageLinks('61 minutes');

      expect(await reset(token)).toMatchObject(LINK_NOT_VALID);
      await expectUnchanged();
    });

    it('rejects a link opened a second time', async () => {
      const token = await linkFor(ana.email);
      await reset(token);

      expect(await reset(token, 'a-third-made-up-password')).toMatchObject(LINK_NOT_VALID);
      expect((await signIn(ana.email, NEW_PASSWORD)).status).toBe(204);
    });

    it('accepts only one of two uses at the same moment', async () => {
      const token = await linkFor(ana.email);

      const answers = await Promise.all([reset(token), reset(token)]);

      expect(answers.map((answer) => answer.status).toSorted((a, b) => a - b)).toEqual([204, 400]);
    });

    it('rejects a link whose token was changed', async () => {
      const token = await linkFor(ana.email);

      const changed = `${token.slice(0, -1)}${token.endsWith('A') ? 'B' : 'A'}`;

      expect(await reset(changed)).toMatchObject(LINK_NOT_VALID);
      await expectUnchanged();
    });

    it('rejects a verification link used as a reset link', async () => {
      const ben = await createAccount(testApp.auth, db, 'Ben Santos', { verified: false });
      await testApp.send('POST', 'auth/verify-email/resend', { body: { email: ben.email } });
      await outcomeLogged('verification_email_sent');
      const text = testApp.emails.sentTo(ben.email)[0]?.text ?? '';
      const token = /#token=([\w-]+)/.exec(text)?.[1] ?? '';
      expect(token).not.toBe('');

      expect(await reset(token)).toMatchObject(LINK_NOT_VALID);
    });
  });

  describe("with another user's link", () => {
    it('sets only the password of the person it was sent to, and the session using it gains nothing', async () => {
      const ben = await createAccount(testApp.auth, db, 'Ben Santos');
      const benSignedIn = await signIn(ben.email, TEST_PASSWORD);
      const token = await linkFor(ana.email);

      const answer = await reset(token, NEW_PASSWORD, benSignedIn.cookie);

      expect(answer.status).toBe(204);
      expect(answer.setCookie).toEqual([]);
      // Ana's password changed, Ben's did not.
      expect((await signIn(ana.email, NEW_PASSWORD)).status).toBe(204);
      expect((await signIn(ben.email, NEW_PASSWORD)).status).toBe(401);
      expect((await signIn(ben.email, TEST_PASSWORD)).status).toBe(204);
      // Ben's session is still Ben's: no HOA, where Ana has one.
      expect(await testApp.send('GET', 'auth/me', { cookie: benSignedIn.cookie })).toMatchObject({
        status: 200,
        body: { isProductOwner: false, membership: null },
      });
    });
  });

  it('stores the new password only as an Argon2id hash, and logs neither it nor the token', async () => {
    const token = await linkFor(ana.email);
    await reset(token);

    const [credential] = await db
      .select({ passwordHash: accountCredentials.passwordHash })
      .from(accountCredentials)
      .where(
        and(
          eq(accountCredentials.ownerAccountId, ana.accountId),
          eq(accountCredentials.providerId, 'credential'),
        ),
      );
    expect(credential?.passwordHash).toMatch(/^\$argon2id\$/);
    const log = testApp.logged.join('\n');
    expect(log).toContain(`{"event":"password_reset","accountId":${String(ana.accountId)}}`);
    expect(log).not.toContain(token);
    expect(log).not.toContain(NEW_PASSWORD);
    expect(log).not.toContain(ana.email);
  });

  it('gives an account that has no password yet its first one', async () => {
    await db.delete(accountCredentials).where(eq(accountCredentials.ownerAccountId, ana.accountId));

    await reset(await linkFor(ana.email));

    expect((await signIn(ana.email, NEW_PASSWORD)).status).toBe(204);
    await expect(db.$count(accounts)).resolves.toBe(1);
  });
});
