import { type INestApplication, Logger, type LoggerService } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAccount, TEST_PASSWORD, type TestAccount } from '../../test/accounts.js';
import { openTestDatabase } from '../../test/test-database.js';
import { AppConfig, loadAppConfig } from '../config/app-config.js';
import { ConfigModule } from '../config/config.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { ErrorsModule } from '../errors/errors.module.js';
import { LoggingModule } from '../logging/logging.module.js';
import { AUTH, type Auth, createAuth } from './auth.js';
import { AuthModule } from './auth.module.js';
import {
  hoas,
  lots,
  type MembershipRole,
  memberships,
  type MembershipStatus,
  sessions,
} from './auth.schema.js';

/** The PWA's address in tests, from `vitest.config.ts`. */
const APP_ORIGIN = 'http://localhost:5173';
const WRONG = {
  status: 401,
  body: { code: 'wrong_email_or_password', message: 'Wrong email or password' },
};

const testDatabase = openTestDatabase();
const { db } = testDatabase;

/** Collects warnings, to check what a failed sign-in writes to the log. */
class RecordingLogger implements LoggerService {
  readonly warnings: string[] = [];

  log(): void {
    // Not needed by these tests.
  }

  error(): void {
    // Not needed by these tests.
  }

  warn(message: unknown): void {
    this.warnings.push(String(message));
  }
}

interface Answer {
  readonly status: number;
  readonly body: unknown;
  /** The `Cookie` header a browser would send after this answer. */
  readonly cookie: string;
  readonly setCookie: readonly string[];
}

describe('signing in with email and password', () => {
  let app: INestApplication;
  let auth: Auth;
  let baseUrl: string;
  let hoaId: number;
  let lotId: number;
  const written = new RecordingLogger();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule, LoggingModule, DatabaseModule, ErrorsModule, AuthModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.listen(0);
    baseUrl = await app.getUrl();
    auth = moduleRef.get<Auth>(AUTH);
    Logger.overrideLogger(written);
  });

  beforeEach(async () => {
    await testDatabase.reset();
    written.warnings.length = 0;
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
    Logger.overrideLogger(false);
    await app.close();
    await testDatabase.close();
  });

  async function member(
    name: string,
    status: MembershipStatus,
    role: MembershipRole = 'hoa_member',
    options: { verified?: boolean } = {},
  ): Promise<TestAccount> {
    const account = await createAccount(auth, db, name, options);
    await testDatabase.across((tx) =>
      tx.insert(memberships).values({
        accountId: account.accountId,
        hoaId,
        role,
        status,
        ...(role === 'hoa_member' ? { lotId, residency: 'owner' as const } : {}),
      }),
    );
    return account;
  }

  async function send(
    method: 'GET' | 'POST',
    path: string,
    options: { body?: unknown; cookie?: string; origin?: string | null } = {},
  ): Promise<Answer> {
    const headers = new Headers();
    if (options.origin !== null) {
      headers.set('origin', options.origin ?? APP_ORIGIN);
    }
    if (options.cookie !== undefined) {
      headers.set('cookie', options.cookie);
    }
    if (options.body !== undefined) {
      headers.set('content-type', 'application/json');
    }
    const response = await fetch(`${baseUrl}/auth/${path}`, {
      method,
      headers,
      ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
    });
    const text = await response.text();
    const setCookie = response.headers.getSetCookie();
    return {
      status: response.status,
      body: text === '' ? undefined : (JSON.parse(text) as unknown),
      setCookie,
      cookie: setCookie.map((value) => value.split(';')[0]).join('; '),
    };
  }

  function signIn(email: string, password: string = TEST_PASSWORD): Promise<Answer> {
    return send('POST', 'sign-in', { body: { email, password } });
  }

  describe('with the correct email and password', () => {
    it('signs an approved member in, and the session reaches their HOA', async () => {
      const { email } = await member('Juan Cruz', 'active');

      const answer = await signIn(email);

      expect(answer.status).toBe(204);
      expect(answer.body).toBeUndefined();
      await expect(db.$count(sessions)).resolves.toBe(1);
      expect(await send('GET', 'me', { cookie: answer.cookie })).toMatchObject({
        status: 200,
        body: { isProductOwner: false, membership: { hoaId, role: 'hoa_member' } },
      });
    });

    it('accepts the email in capitals and with spaces around it', async () => {
      await member('Juan Cruz', 'active');

      const answer = await signIn('  Juan.Cruz@HOA-Hub.test ');

      expect(answer.status).toBe(204);
    });

    it('signs a pending member in, with no HOA yet', async () => {
      const { email } = await member('Ben Santos', 'pending');

      const answer = await signIn(email);

      expect(answer.status).toBe(204);
      expect(await send('GET', 'me', { cookie: answer.cookie })).toMatchObject({
        status: 200,
        body: { isProductOwner: false, membership: null },
      });
    });

    it('keeps the session in an HTTP-only, same-site cookie and nowhere else', async () => {
      const { email } = await member('Juan Cruz', 'active');

      const answer = await signIn(email);

      const sessionCookie = answer.setCookie.find((value) => value.includes('session_token'));
      expect(sessionCookie).toMatch(/; HttpOnly/i);
      expect(sessionCookie).toMatch(/; SameSite=Lax/i);
      expect(sessionCookie).toMatch(/; Path=\//i);
      expect(sessionCookie).not.toMatch(/; Domain=/i);
      // Nothing but cookies carries it: the answer has no body.
      expect(answer.body).toBeUndefined();
    });
  });

  describe('with a wrong password or an unknown email', () => {
    it('gives the same answer in both cases and creates no session', async () => {
      const { email } = await member('Juan Cruz', 'active');

      const wrongPassword = await signIn(email, 'not-the-password');
      const unknownEmail = await signIn('nobody@hoa-hub.test', 'not-the-password');

      expect(wrongPassword).toMatchObject(WRONG);
      expect(unknownEmail).toMatchObject(WRONG);
      expect(unknownEmail.body).toEqual(wrongPassword.body);
      expect(wrongPassword.setCookie).toEqual([]);
      expect(unknownEmail.setCookie).toEqual([]);
      await expect(db.$count(sessions)).resolves.toBe(0);
    });

    it('logs the failure with no password and no email address', async () => {
      const { email } = await member('Juan Cruz', 'active');

      await signIn(email, 'not-the-password');

      const lines = written.warnings.filter((line) => line.includes('sign_in_failed'));
      expect(lines).toEqual(['{"event":"sign_in_failed","reason":"invalid_email_or_password"}']);
      expect(written.warnings.join('\n')).not.toContain(email);
      expect(written.warnings.join('\n')).not.toContain('not-the-password');
    });
  });

  describe('with an email that is not verified yet', () => {
    it('does not sign in, and says the verification email can be sent again', async () => {
      const { email } = await member('Ana Reyes', 'pending', 'hoa_member', { verified: false });

      const answer = await signIn(email);

      expect(answer).toMatchObject({
        status: 403,
        body: {
          code: 'email_not_verified',
          message:
            'Verify your email before you sign in. You can ask for the verification email again.',
        },
      });
      expect(answer.setCookie).toEqual([]);
      await expect(db.$count(sessions)).resolves.toBe(0);
    });

    it('still answers a wrong password the usual way, so it does not confirm the account', async () => {
      const { email } = await member('Ana Reyes', 'pending', 'hoa_member', { verified: false });

      expect(await signIn(email, 'not-the-password')).toMatchObject(WRONG);
    });
  });

  describe('with an account its HOA removed', () => {
    it('does not sign in, and says the access has ended', async () => {
      const { email } = await member('Rico Santos', 'removed', 'security');

      const answer = await signIn(email);

      expect(answer).toMatchObject({
        status: 403,
        body: {
          code: 'access_ended',
          message: 'Your access has ended. Contact your HOA if you think this is a mistake.',
        },
      });
      expect(answer.setCookie).toEqual([]);
      await expect(db.$count(sessions)).resolves.toBe(0);
    });

    it('still answers a wrong password the usual way', async () => {
      const { email } = await member('Rico Santos', 'removed', 'security');

      expect(await signIn(email, 'not-the-password')).toMatchObject(WRONG);
    });
  });

  describe('with input that does not fit', () => {
    it('refuses a field it does not expect', async () => {
      const { email } = await member('Juan Cruz', 'active');

      const answer = await send('POST', 'sign-in', {
        body: { email, password: TEST_PASSWORD, role: 'hoa_admin' },
      });

      expect(answer).toMatchObject({ status: 400, body: { code: 'invalid_input' } });
      await expect(db.$count(sessions)).resolves.toBe(0);
    });

    it('says which field is wrong', async () => {
      const answer = await send('POST', 'sign-in', { body: { email: 'not-an-email' } });

      expect(answer.status).toBe(400);
      expect(answer.body).toMatchObject({
        code: 'invalid_input',
        message: 'Check the details and try again.',
        fields: [
          { field: 'email', message: 'Enter a valid email address.' },
          { field: 'password' },
        ],
      });
    });
  });

  it('refuses a sign-in sent from another site', async () => {
    const { email } = await member('Juan Cruz', 'active');

    const answer = await send('POST', 'sign-in', {
      body: { email, password: TEST_PASSWORD },
      origin: 'https://evil.example',
    });

    expect(answer.status).toBe(403);
    await expect(db.$count(sessions)).resolves.toBe(0);
  });

  describe('signing out', () => {
    it('ends the session on the server and clears the cookie', async () => {
      const { email } = await member('Juan Cruz', 'active');
      const { cookie } = await signIn(email);

      const answer = await send('POST', 'sign-out', { cookie });

      expect(answer.status).toBe(204);
      expect(answer.setCookie.some((value) => /session_token=;/.test(value))).toBe(true);
      await expect(db.$count(sessions)).resolves.toBe(0);
      expect((await send('GET', 'me', { cookie })).status).toBe(401);
    });

    it('needs a session', async () => {
      expect((await send('POST', 'sign-out')).status).toBe(401);
    });
  });

  it('marks the session cookie Secure when the app is served over HTTPS', async () => {
    const local = loadAppConfig();
    const hosted = createAuth(
      db,
      new AppConfig({
        port: local.port,
        databaseUrl: local.databaseUrl,
        smtpUrl: local.smtpUrl,
        mailFrom: local.mailFrom,
        appUrl: 'https://hoa-hub.test',
        authSecret: local.authSecret,
      }),
    );
    const { email } = await createAccount(hosted, db, 'Liza Tan');

    const { headers } = await hosted.api.signInEmail({
      body: { email, password: TEST_PASSWORD },
      returnHeaders: true,
    });

    const sessionCookie = headers.getSetCookie().find((value) => value.includes('session_token'));
    expect(sessionCookie).toMatch(/^__Secure-/);
    expect(sessionCookie).toMatch(/; Secure/i);
    expect(sessionCookie).toMatch(/; HttpOnly/i);
  });
});
