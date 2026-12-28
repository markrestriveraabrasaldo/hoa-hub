import { EventEmitter, once } from 'node:events';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAccount, TEST_PASSWORD, type TestAccount } from '../../test/accounts.js';
import { type Answer, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { accounts, linkTokens } from './auth.schema.js';

const LINK_NOT_VALID = {
  status: 400,
  body: {
    code: 'link_not_valid',
    message: 'This link has expired or was already used. Ask for a new one.',
  },
};

const testDatabase = openTestDatabase();
const { db } = testDatabase;

async function isVerified(accountId: number): Promise<boolean> {
  const [row] = await db
    .select({ emailVerified: accounts.emailVerified })
    .from(accounts)
    .where(eq(accounts.id, accountId));
  return row?.emailVerified ?? false;
}

/** Moves the clock on by making every link older. */
async function ageLinks(interval: string): Promise<void> {
  await db.update(linkTokens).set({
    createdAt: sql`${linkTokens.createdAt} - ${interval}::interval`,
    expiresAt: sql`${linkTokens.expiresAt} - ${interval}::interval`,
  });
}

describe('verifying an email address', () => {
  let testApp: TestApp;
  let ana: TestAccount;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    testApp.emails.sent.length = 0;
    testApp.emails.comeBack();
    testApp.logged.length = 0;
    ana = await createAccount(testApp.auth, db, 'Ana Reyes', { verified: false });
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  function askAgain(email: string): Promise<Answer> {
    return testApp.send('POST', 'auth/verify-email/resend', { body: { email } });
  }

  /** The email goes out after the answer, so wait until the log says how it ended. */
  async function outcomeLogged(event: string, times = 1): Promise<void> {
    await vi.waitFor(() => {
      expect(testApp.logged.filter((line) => line.includes(`"${event}"`))).toHaveLength(times);
    });
  }

  /** Asks for a link and waits until it is in the inbox. */
  async function resend(email: string): Promise<void> {
    const sentBefore = testApp.logged.filter((line) =>
      line.includes('"verification_email_sent"'),
    ).length;
    await askAgain(email);
    await outcomeLogged('verification_email_sent', sentBefore + 1);
  }

  function verify(token: string): Promise<Answer> {
    return testApp.send('POST', 'auth/verify-email', { body: { token } });
  }

  function signIn(email: string): Promise<Answer> {
    return testApp.send('POST', 'auth/sign-in', { body: { email, password: TEST_PASSWORD } });
  }

  /** The token in the link of the newest email sent to an address. */
  function tokenSentTo(email: string): string {
    const text = testApp.emails.sentTo(email).at(-1)?.text ?? '';
    const token = /http:\/\/localhost:5173\/verify-email#token=([\w-]+)/.exec(text)?.[1];
    if (token === undefined) {
      throw new Error('No verification link was emailed to that address.');
    }
    return token;
  }

  describe('with a valid link', () => {
    it('marks the email verified, and the account can then sign in', async () => {
      expect((await signIn(ana.email)).status).toBe(403);
      await resend(ana.email);

      const answer = await verify(tokenSentTo(ana.email));

      expect(answer.status).toBe(204);
      await expect(isVerified(ana.accountId)).resolves.toBe(true);
      expect((await signIn(ana.email)).status).toBe(204);
    });

    it('does not sign anyone in by itself', async () => {
      await resend(ana.email);

      const answer = await verify(tokenSentTo(ana.email));

      expect(answer.setCookie).toEqual([]);
    });

    it('works on the last day before it expires', async () => {
      await resend(ana.email);
      await ageLinks('23 hours 59 minutes');

      expect((await verify(tokenSentTo(ana.email))).status).toBe(204);
    });

    it('says in the email that the link works once and for 24 hours', async () => {
      await resend(ana.email);

      expect(testApp.emails.sentTo(ana.email)).toMatchObject([
        { subject: 'Verify your email for HOA Hub' },
      ]);
      expect(testApp.emails.sent[0]?.text).toContain('works once and expires in 24 hours');
    });
  });

  describe('with a link that no longer works', () => {
    it('rejects a link opened a second time', async () => {
      await resend(ana.email);
      const token = tokenSentTo(ana.email);
      await verify(token);

      expect(await verify(token)).toMatchObject(LINK_NOT_VALID);
    });

    it('accepts only one of two opens at the same moment', async () => {
      await resend(ana.email);
      const token = tokenSentTo(ana.email);

      const answers = await Promise.all([verify(token), verify(token)]);

      expect(answers.map((answer) => answer.status).toSorted((a, b) => a - b)).toEqual([204, 400]);
    });

    it('rejects a link after 24 hours, and a new one can be asked for', async () => {
      await resend(ana.email);
      const expired = tokenSentTo(ana.email);
      await ageLinks('24 hours 1 minute');

      expect(await verify(expired)).toMatchObject(LINK_NOT_VALID);
      await expect(isVerified(ana.accountId)).resolves.toBe(false);

      await resend(ana.email);
      expect((await verify(tokenSentTo(ana.email))).status).toBe(204);
      await expect(isVerified(ana.accountId)).resolves.toBe(true);
    });

    it('rejects a link whose token was changed', async () => {
      await resend(ana.email);
      const token = tokenSentTo(ana.email);

      expect(await verify(`${token.slice(0, -1)}${token.endsWith('A') ? 'B' : 'A'}`)).toMatchObject(
        LINK_NOT_VALID,
      );
      expect(await verify('made-up-token')).toMatchObject(LINK_NOT_VALID);
      await expect(isVerified(ana.accountId)).resolves.toBe(false);
    });

    it('rejects an older link once a newer one was sent', async () => {
      await resend(ana.email);
      const older = tokenSentTo(ana.email);
      await ageLinks('2 minutes');
      await resend(ana.email);

      expect(await verify(older)).toMatchObject(LINK_NOT_VALID);
      expect((await verify(tokenSentTo(ana.email))).status).toBe(204);
    });

    it("verifies only the account the link was sent to, never someone else's", async () => {
      const ben = await createAccount(testApp.auth, db, 'Ben Santos', { verified: false });
      await resend(ana.email);

      await verify(tokenSentTo(ana.email));

      await expect(isVerified(ana.accountId)).resolves.toBe(true);
      await expect(isVerified(ben.accountId)).resolves.toBe(false);
    });
  });

  describe('when the email service is down', () => {
    it('answers as always, and the account stays unverified', async () => {
      testApp.emails.goDown();

      const answer = await askAgain(ana.email);
      await outcomeLogged('verification_email_not_sent');

      expect(answer).toEqual(await askAgain('nobody@hoa-hub.test'));
      await expect(isVerified(ana.accountId)).resolves.toBe(false);
      await expect(db.$count(linkTokens)).resolves.toBe(0);
    });

    it('lets the person try again as soon as the service is back', async () => {
      testApp.emails.goDown();
      await askAgain(ana.email);
      await outcomeLogged('verification_email_not_sent');
      testApp.emails.comeBack();

      await resend(ana.email);

      expect((await verify(tokenSentTo(ana.email))).status).toBe(204);
    });
  });

  describe('asking for the email again', () => {
    it('sends nothing within a minute of the last one, and the link already sent still works', async () => {
      await resend(ana.email);
      await ageLinks('59 seconds');

      await askAgain(ana.email);
      await outcomeLogged('verification_email_skipped');

      expect(testApp.emails.sent).toHaveLength(1);
      expect((await verify(tokenSentTo(ana.email))).status).toBe(204);
    });

    it('sends again once a minute has passed', async () => {
      await resend(ana.email);
      await ageLinks('61 seconds');

      await resend(ana.email);

      expect(testApp.emails.sentTo(ana.email)).toHaveLength(2);
    });

    it('sends one email when two requests arrive at the same moment', async () => {
      await Promise.all([askAgain(ana.email), askAgain(ana.email)]);
      await outcomeLogged('verification_email_sent');
      await outcomeLogged('verification_email_skipped');

      expect(testApp.emails.sent).toHaveLength(1);
    });

    it('answers the same for every address, however often it is asked', async () => {
      const juan = await createAccount(testApp.auth, db, 'Juan Cruz');

      const answers = [];
      for (const email of [ana.email, juan.email, 'nobody@hoa-hub.test']) {
        answers.push(await askAgain(email), await askAgain(email));
      }
      await outcomeLogged('verification_email_sent');
      await outcomeLogged('verification_email_skipped');

      expect(answers[0]).toMatchObject({ status: 204, body: undefined });
      for (const answer of answers) {
        expect(answer).toEqual(answers[0]);
      }
      // Only the account that still needs verifying got an email.
      expect(testApp.emails.sent.map((message) => message.to)).toEqual([ana.email]);
    });

    it('answers without waiting for the email to go out', async () => {
      const emailService = new EventEmitter();
      const send = vi.spyOn(testApp.emails, 'send').mockImplementationOnce(async () => {
        await once(emailService, 'answers');
      });

      const answer = await askAgain(ana.email);

      expect(answer.status).toBe(204);
      expect(testApp.logged.join('\n')).not.toContain('verification_email_sent');
      await vi.waitFor(() => {
        expect(send).toHaveBeenCalledOnce();
      });
      emailService.emit('answers');
      await outcomeLogged('verification_email_sent');
    });

    it('accepts the address in capitals', async () => {
      await askAgain('Ana.Reyes@HOA-Hub.test');
      await outcomeLogged('verification_email_sent');

      expect(testApp.emails.sentTo(ana.email)).toHaveLength(1);
    });
  });

  describe('keeping the token secret', () => {
    it('stores only a hash of the token', async () => {
      await resend(ana.email);
      const token = tokenSentTo(ana.email);

      const rows = await db.select().from(linkTokens);

      expect(rows).toHaveLength(1);
      expect(JSON.stringify(rows)).not.toContain(token);
      expect(rows[0]).toMatchObject({
        identifier: expect.stringMatching(/^verify-email:[0-9a-f]{64}$/) as unknown,
        value: String(ana.accountId),
      });
    });

    it('never writes the token or the email address to the log', async () => {
      await resend(ana.email);
      const token = tokenSentTo(ana.email);
      await verify(token);
      await verify(token);

      const log = testApp.logged.join('\n');
      expect(log).toContain(
        `{"event":"verification_email_sent","accountId":${String(ana.accountId)}}`,
      );
      expect(log).toContain(`{"event":"email_verified","accountId":${String(ana.accountId)}}`);
      expect(log).not.toContain(token);
      expect(log).not.toContain(ana.email);
    });

    it('makes a different, long token for every link', async () => {
      await resend(ana.email);
      const first = tokenSentTo(ana.email);
      await ageLinks('2 minutes');
      await resend(ana.email);
      const second = tokenSentTo(ana.email);

      expect(first).not.toBe(second);
      expect(first.length).toBeGreaterThanOrEqual(43);
    });
  });

  describe('with input that does not fit', () => {
    it('refuses a request with no token, and one with extra fields', async () => {
      const none = await testApp.send('POST', 'auth/verify-email', { body: {} });
      const extra = await testApp.send('POST', 'auth/verify-email', {
        body: { token: 'made-up-token', accountId: ana.accountId },
      });

      expect(none).toMatchObject({ status: 400, body: { code: 'invalid_input' } });
      expect(extra).toMatchObject({ status: 400, body: { code: 'invalid_input' } });
    });

    it('refuses a resend for something that is not an email address', async () => {
      const answer = await askAgain('not-an-email');

      expect(answer).toMatchObject({
        status: 400,
        body: {
          code: 'invalid_input',
          fields: [{ field: 'email', message: 'Enter a valid email address.' }],
        },
      });
    });
  });
});
