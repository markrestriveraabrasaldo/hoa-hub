import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createAccount, TEST_PASSWORD, type TestAccount } from '../../test/accounts.js';
import { type Answer, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { AppConfig, loadAppConfig } from '../config/app-config.js';
import { AppLogger } from '../logging/app-logger.js';
import { GoogleUnavailableError } from './auth-errors.js';
import { createAuth } from './auth.js';
import { accountCredentials, accounts, hoas, memberships, sessions } from './auth.schema.js';
import { GOOGLE_TIMEOUT_MS, GoogleSignInService } from './google-sign-in.service.js';

const GOOGLE_TOKEN_ADDRESS = 'https://oauth2.googleapis.com/token';
const HOME = 'http://localhost:5173/';
const SIGN_IN_PAGE = 'http://localhost:5173/sign-in';

const testDatabase = openTestDatabase();
const { db } = testDatabase;
const realFetch = globalThis.fetch;

/** Answers in Google's place. Every other request, such as the test's own, goes through. */
function whenGoogleIsAsked(answer: () => Promise<Response>) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    const address = input instanceof Request ? input.url : String(input);
    return address.startsWith(GOOGLE_TOKEN_ADDRESS) ? answer() : realFetch(input, init);
  });
}

interface GooglePerson {
  readonly email: string;
  readonly verified?: boolean;
  readonly id?: string;
}

function part(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

/** What Google's token address answers for one person. The tokens are made up. */
function googleSays({ email, verified = true, id = 'google-person-1' }: GooglePerson) {
  const claims = {
    iss: 'https://accounts.google.com',
    sub: id,
    email,
    email_verified: verified,
    name: 'A Name From Google',
    picture: 'https://pictures.example/1.png',
  };
  return () =>
    Promise.resolve(
      Response.json({
        access_token: 'made-up-access-token',
        refresh_token: 'made-up-refresh-token',
        id_token: `${part({ alg: 'RS256' })}.${part(claims)}.made-up-signature`,
        expires_in: 3600,
        token_type: 'Bearer',
        scope: 'openid email profile',
      }),
    );
}

function googleLinks(): Promise<number> {
  return db.$count(accountCredentials, eq(accountCredentials.providerId, 'google'));
}

async function expectNobodySignedIn(): Promise<void> {
  await expect(db.$count(sessions)).resolves.toBe(0);
  await expect(googleLinks()).resolves.toBe(0);
}

describe('signing in with Google', () => {
  let testApp: TestApp;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    testApp.emails.sent.length = 0;
    testApp.logged.length = 0;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  async function member(name: string, status: 'active' | 'removed'): Promise<TestAccount> {
    const account = await createAccount(testApp.auth, db, name);
    await testDatabase.across(async (tx) => {
      const [hoa] = await tx
        .insert(hoas)
        .values({ name: 'Greenfield Village' })
        .returning({ id: hoas.id });
      await tx.insert(memberships).values({
        accountId: account.accountId,
        hoaId: hoa?.id ?? 0,
        role: 'security',
        status,
      });
    });
    return account;
  }

  /** Presses the Google button. Gives the cookies and the state Google would send back. */
  async function start(): Promise<{ cookie: string; state: string; url: URL }> {
    const answer = await testApp.send('POST', 'auth/google');
    expect(answer.status).toBe(200);
    const { url: address } = z.object({ url: z.url() }).parse(answer.body);
    const url = new URL(address);
    return { cookie: answer.cookie, state: url.searchParams.get('state') ?? '', url };
  }

  function comeBack(query: Record<string, string>, cookie?: string): Promise<Answer> {
    return testApp.send('GET', `auth/callback/google?${new URLSearchParams(query).toString()}`, {
      origin: null,
      ...(cookie === undefined ? {} : { cookie }),
    });
  }

  /** The whole trip to Google and back. */
  async function signInWithGoogle(): Promise<Answer> {
    const { cookie, state } = await start();
    return comeBack({ code: 'made-up-code', state }, cookie);
  }

  it('sends the browser to Google, to come back to our own address', async () => {
    const { url } = await start();

    expect(url.origin).toBe('https://accounts.google.com');
    expect(url.searchParams.get('redirect_uri')).toBe(
      'http://localhost:5173/api/auth/callback/google',
    );
    expect(url.searchParams.get('scope')?.split(' ').toSorted()).toEqual([
      'email',
      'openid',
      'profile',
    ]);
    expect(url.href).not.toContain('test-only-client-secret');
  });

  describe('with an account that has the same verified email', () => {
    it('signs in to that same account', async () => {
      const { accountId, email } = await member('Rico Santos', 'active');
      whenGoogleIsAsked(googleSays({ email }));

      const answer = await signInWithGoogle();

      expect(answer).toMatchObject({ status: 302, location: HOME });
      expect(await testApp.send('GET', 'auth/me', { cookie: answer.cookie })).toMatchObject({
        status: 200,
        body: { membership: { role: 'security' } },
      });
      await expect(db.$count(accounts)).resolves.toBe(1);
      await expect(db.$count(sessions, eq(sessions.accountId, accountId))).resolves.toBe(1);
    });

    it('works again the next time, and the password still works too', async () => {
      const { email } = await member('Rico Santos', 'active');
      whenGoogleIsAsked(googleSays({ email }));
      await signInWithGoogle();

      expect((await signInWithGoogle()).location).toBe(HOME);
      const byPassword = await testApp.send('POST', 'auth/sign-in', {
        body: { email, password: TEST_PASSWORD },
      });

      expect(byPassword.status).toBe(204);
      await expect(googleLinks()).resolves.toBe(1);
    });

    it("never mixes up Google's id for a person with our own account ids", async () => {
      const rico = await member('Rico Santos', 'active');
      const maria = await createAccount(testApp.auth, db, 'Maria Lim');
      // Google's id for Rico happens to be the number of Maria's account.
      whenGoogleIsAsked(googleSays({ email: rico.email, id: String(maria.accountId) }));

      await signInWithGoogle();
      await signInWithGoogle();

      await expect(db.$count(sessions, eq(sessions.accountId, rico.accountId))).resolves.toBe(2);
      await expect(db.$count(sessions, eq(sessions.accountId, maria.accountId))).resolves.toBe(0);
    });

    it("keeps none of Google's tokens, and changes no name or picture", async () => {
      const { email } = await member('Rico Santos', 'active');
      whenGoogleIsAsked(googleSays({ email }));
      await signInWithGoogle();
      await signInWithGoogle();

      const [link] = await db
        .select()
        .from(accountCredentials)
        .where(eq(accountCredentials.providerId, 'google'));
      expect(link).toMatchObject({
        accessToken: null,
        refreshToken: null,
        idToken: null,
        scope: null,
      });
      const [account] = await db.select().from(accounts);
      expect(account).toMatchObject({ name: 'Rico Santos', image: null });
      expect(testApp.logged.join('\n')).not.toContain(email);
    });

    it('works during a lockout, which blocks only password sign-in', async () => {
      const { email } = await member('Rico Santos', 'active');
      for (let tried = 0; tried < 5; tried += 1) {
        await testApp.send('POST', 'auth/sign-in', { body: { email, password: 'wrong-one' } });
      }
      whenGoogleIsAsked(googleSays({ email }));

      const answer = await signInWithGoogle();

      expect(answer.location).toBe(HOME);
      expect((await testApp.send('GET', 'auth/me', { cookie: answer.cookie })).status).toBe(200);
    });
  });

  it('creates no account for someone new, and points them to the join link', async () => {
    whenGoogleIsAsked(googleSays({ email: 'nobody@hoa-hub.test' }));

    const answer = await signInWithGoogle();

    expect(answer).toMatchObject({ status: 302, location: `${SIGN_IN_PAGE}?google=no_account` });
    await expect(db.$count(accounts)).resolves.toBe(0);
    await expectNobodySignedIn();
  });

  describe('when Google has not verified the email', () => {
    it('does not sign in or link the account', async () => {
      const { email } = await member('Rico Santos', 'active');
      whenGoogleIsAsked(googleSays({ email, verified: false }));

      const answer = await signInWithGoogle();

      expect(answer.location).toBe(`${SIGN_IN_PAGE}?google=google_email_not_verified`);
      await expectNobodySignedIn();
    });

    it('does not sign in even if the account was linked before', async () => {
      const { email } = await member('Rico Santos', 'active');
      whenGoogleIsAsked(googleSays({ email }));
      await signInWithGoogle();
      await db.delete(sessions);
      whenGoogleIsAsked(googleSays({ email, verified: false }));

      const answer = await signInWithGoogle();

      expect(answer.location).toBe(`${SIGN_IN_PAGE}?google=google_email_not_verified`);
      await expect(db.$count(sessions)).resolves.toBe(0);
    });
  });

  it('does not link an account that never verified its own email', async () => {
    const { email } = await createAccount(testApp.auth, db, 'Ana Reyes', { verified: false });
    whenGoogleIsAsked(googleSays({ email }));

    const answer = await signInWithGoogle();

    expect(answer.location).toBe(`${SIGN_IN_PAGE}?google=email_not_verified`);
    await expectNobodySignedIn();
  });

  it('does not sign in a person their HOA removed', async () => {
    const { email } = await member('Rico Santos', 'removed');
    whenGoogleIsAsked(googleSays({ email }));

    const answer = await signInWithGoogle();

    expect(answer.location).toBe(`${SIGN_IN_PAGE}?google=access_ended`);
    await expect(db.$count(sessions)).resolves.toBe(0);
  });

  describe('when Google is unavailable', () => {
    it.each([
      ['fails', () => Promise.resolve(new Response('down', { status: 503 }))],
      ['cannot be reached', () => Promise.reject(new TypeError('fetch failed'))],
    ])('says so when Google %s, and the password still works', async (_, google) => {
      const { email } = await member('Rico Santos', 'active');
      whenGoogleIsAsked(google);

      const answer = await signInWithGoogle();

      expect(answer).toMatchObject({ status: 302, location: `${SIGN_IN_PAGE}?google=unavailable` });
      await expectNobodySignedIn();
      const byPassword = await testApp.send('POST', 'auth/sign-in', {
        body: { email, password: TEST_PASSWORD },
      });
      expect(byPassword.status).toBe(204);
    });

    it('gives up on Google after ten seconds', async () => {
      await member('Rico Santos', 'active');
      const { cookie, state } = await start();
      const google = vi.fn<() => Promise<Response>>(() => new Promise(() => undefined));
      whenGoogleIsAsked(google);
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true });

      const waiting = comeBack({ code: 'made-up-code', state }, cookie);
      await vi.waitFor(() => {
        expect(google).toHaveBeenCalled();
      });
      vi.advanceTimersByTime(GOOGLE_TIMEOUT_MS);

      expect((await waiting).location).toBe(`${SIGN_IN_PAGE}?google=unavailable`);
    });

    it('says so when this server has no Google credentials', async () => {
      const { port, databaseUrl, smtpUrl, mailFrom, appUrl, authSecret } = loadAppConfig();
      const config = new AppConfig({
        port,
        databaseUrl,
        smtpUrl,
        mailFrom,
        appUrl,
        authSecret,
      });
      const service = new GoogleSignInService(createAuth(db, config), config, new AppLogger());

      await expect(service.start()).rejects.toBeInstanceOf(GoogleUnavailableError);
    });
  });

  describe('with an answer that is not from the trip this browser started', () => {
    it.each(['no state', 'made-up state', "another browser's state"])(
      'signs nobody in with %s',
      async (kind) => {
        const { email } = await member('Rico Santos', 'active');
        const google = whenGoogleIsAsked(googleSays({ email }));
        const mine = await start();
        const theirs = await start();
        const state = { 'no state': '', 'made-up state': 'made-up' }[kind] ?? theirs.state;

        const answer = await comeBack({ code: 'made-up-code', state }, mine.cookie);

        expect(answer.location).toBe(`${SIGN_IN_PAGE}?google=unavailable`);
        await expectNobodySignedIn();
        expect(google).not.toHaveBeenCalledWith(GOOGLE_TOKEN_ADDRESS, expect.anything());
      },
    );

    it('signs nobody in when the same answer arrives twice', async () => {
      const { email } = await member('Rico Santos', 'active');
      whenGoogleIsAsked(googleSays({ email }));
      const { cookie, state } = await start();
      await comeBack({ code: 'made-up-code', state }, cookie);

      const again = await comeBack({ code: 'made-up-code', state }, cookie);

      expect(again.location).toBe(`${SIGN_IN_PAGE}?google=unavailable`);
      await expect(db.$count(sessions)).resolves.toBe(1);
    });
  });

  it("goes back to the sign-in page when the person says no on Google's page", async () => {
    const { cookie, state } = await start();

    const answer = await comeBack({ error: 'access_denied', state }, cookie);

    expect(answer.location).toBe(`${SIGN_IN_PAGE}?google=cancelled`);
  });
});
