import { Controller, Get, type INestApplication, Post } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAccount, signInCookie } from '../../test/accounts.js';
import { FakeEmailSender } from '../../test/fake-email-sender.js';
import { openTestDatabase } from '../../test/test-database.js';
import { ConfigModule } from '../config/config.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { ErrorsModule } from '../errors/errors.module.js';
import { EmailSender } from '../email/email-sender.js';
import { EmailModule } from '../email/email.module.js';
import { LoggingModule } from '../logging/logging.module.js';
import { Allow, CurrentCaller, Public } from './access.js';
import { AUTH, type Auth } from './auth.js';
import { AuthModule } from './auth.module.js';
import {
  accounts,
  hoas,
  lots,
  type MembershipRole,
  memberships,
  type MembershipStatus,
} from './auth.schema.js';
import type { Caller } from './caller.js';

/** Routes that stand for the real ones later tasks add, one per kind of access. */
@Controller('probe')
class ProbeController {
  @Public()
  @Get('public')
  open(): { ok: true } {
    return { ok: true };
  }

  @Allow('signed_in')
  @Get('me')
  me(@CurrentCaller() caller: Caller): Caller {
    return caller;
  }

  @Allow('hoa_admin', 'hoa_member', 'security')
  @Get('hoa')
  hoaData(@CurrentCaller() caller: Caller): { hoaId: number | undefined } {
    return { hoaId: caller.membership?.hoaId };
  }

  @Allow('hoa_admin')
  @Post('admin-action')
  adminAction(): { done: true } {
    return { done: true };
  }

  @Allow('product_owner')
  @Post('create-hoa')
  createHoa(): { done: true } {
    return { done: true };
  }

  // No rule on purpose: what a developer gets when they forget one.
  @Get('forgotten')
  forgotten(): { ok: true } {
    return { ok: true };
  }
}

/** The PWA's address in tests, from `vitest.config.ts`. */
const APP_ORIGIN = 'http://localhost:5173';
const testDatabase = openTestDatabase();
const { db } = testDatabase;

function createHoa(name: string): Promise<{ hoaId: number; lotId: number }> {
  return testDatabase.across(async (tx) => {
    const [hoa] = await tx.insert(hoas).values({ name }).returning({ id: hoas.id });
    const hoaId = hoa?.id ?? 0;
    const [lot] = await tx
      .insert(lots)
      .values({ hoaId, name: 'Lot 14' })
      .returning({ id: lots.id });
    return { hoaId, lotId: lot?.id ?? 0 };
  });
}

describe('AccessGuard', () => {
  let app: INestApplication;
  let auth: Auth;
  let baseUrl: string;
  let hoaA: { hoaId: number; lotId: number };
  let hoaB: { hoaId: number; lotId: number };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule, LoggingModule, DatabaseModule, EmailModule, ErrorsModule, AuthModule],
      controllers: [ProbeController],
    })
      .overrideProvider(EmailSender)
      .useValue(new FakeEmailSender())
      .compile();
    app = moduleRef.createNestApplication();
    // The refusals these tests cause on purpose would otherwise fill the output.
    app.useLogger(false);
    await app.listen(0);
    baseUrl = await app.getUrl();
    auth = moduleRef.get<Auth>(AUTH);
  });

  beforeEach(async () => {
    await testDatabase.reset();
    hoaA = await createHoa('Greenfield Village');
    hoaB = await createHoa('WC Village 3');
  });

  afterAll(async () => {
    await app.close();
    await testDatabase.close();
  });

  /** A new person with a verified email, signed in. */
  async function signUp(
    name: string,
    options: { productOwner?: boolean } = {},
  ): Promise<{ accountId: number; cookie: string }> {
    const { accountId, email } = await createAccount(auth, db, name, options);
    return { accountId, cookie: await signInCookie(auth, email) };
  }

  /** Signs the person in first, so the tests also cover a membership that changes afterwards. */
  async function signUpWithMembership(
    name: string,
    role: MembershipRole,
    status: MembershipStatus,
    hoa = hoaA,
  ): Promise<{ accountId: number; cookie: string }> {
    const person = await signUp(name);
    await testDatabase.across((tx) =>
      tx.insert(memberships).values({
        accountId: person.accountId,
        hoaId: hoa.hoaId,
        role,
        status,
        ...(role === 'hoa_member' ? { lotId: hoa.lotId, residency: 'owner' as const } : {}),
      }),
    );
    return person;
  }

  function signUpProductOwner(name: string): Promise<{ accountId: number; cookie: string }> {
    return signUp(name, { productOwner: true });
  }

  async function call(
    method: 'GET' | 'POST',
    path: string,
    cookie?: string,
    extraHeaders: Record<string, string> = {},
  ): Promise<{ status: number; body: unknown }> {
    const response = await fetch(`${baseUrl}/probe/${path}`, {
      method,
      headers: { origin: APP_ORIGIN, ...(cookie === undefined ? {} : { cookie }), ...extraHeaders },
    });
    return { status: response.status, body: await response.json() };
  }

  const REFUSED = {
    status: 403,
    body: { code: 'not_allowed', message: 'You are not allowed to do that.' },
  };
  const SIGN_IN_FIRST = {
    status: 401,
    body: { code: 'not_signed_in', message: 'Sign in to continue.' },
  };

  describe('with nobody signed in', () => {
    it('serves a public route', async () => {
      expect(await call('GET', 'public')).toEqual({ status: 200, body: { ok: true } });
    });

    it('refuses every other route', async () => {
      expect(await call('GET', 'me')).toEqual(SIGN_IN_FIRST);
      expect(await call('GET', 'hoa')).toEqual(SIGN_IN_FIRST);
      expect(await call('POST', 'admin-action')).toEqual(SIGN_IN_FIRST);
      expect(await call('POST', 'create-hoa')).toEqual(SIGN_IN_FIRST);
      expect(await call('GET', 'forgotten')).toEqual(SIGN_IN_FIRST);
    });

    it('refuses a made-up or ended session', async () => {
      const { cookie } = await signUpWithMembership('Maria Lim', 'hoa_admin', 'active');
      await db.execute(sql`DELETE FROM sessions`);

      expect(await call('GET', 'hoa', cookie)).toEqual(SIGN_IN_FIRST);
      expect(await call('GET', 'hoa', 'better-auth.session_token=made-up.value')).toEqual(
        SIGN_IN_FIRST,
      );
    });
  });

  describe('an HOA Admin', () => {
    it('may do admin actions and see HOA data, but not Product Owner actions', async () => {
      const { cookie } = await signUpWithMembership('Maria Lim', 'hoa_admin', 'active');

      expect(await call('POST', 'admin-action', cookie)).toEqual({
        status: 201,
        body: { done: true },
      });
      expect(await call('GET', 'hoa', cookie)).toEqual({
        status: 200,
        body: { hoaId: hoaA.hoaId },
      });
      expect(await call('POST', 'create-hoa', cookie)).toEqual(REFUSED);
    });
  });

  describe('an HOA Member and a guard', () => {
    it('see HOA data but are refused admin and Product Owner actions', async () => {
      const member = await signUpWithMembership('Juan Cruz', 'hoa_member', 'active');
      const guard = await signUpWithMembership('Rico Santos', 'security', 'active');

      for (const { cookie } of [member, guard]) {
        expect(await call('GET', 'hoa', cookie)).toEqual({
          status: 200,
          body: { hoaId: hoaA.hoaId },
        });
        expect(await call('POST', 'admin-action', cookie)).toEqual(REFUSED);
        expect(await call('POST', 'create-hoa', cookie)).toEqual(REFUSED);
      }
    });

    it('cannot raise their role or change their HOA with anything they send', async () => {
      const { cookie } = await signUpWithMembership('Juan Cruz', 'hoa_member', 'active');
      const claims = {
        'x-role': 'hoa_admin',
        'x-hoa-id': String(hoaB.hoaId),
        'x-is-product-owner': 'true',
      };

      expect(await call('POST', 'admin-action', cookie, claims)).toEqual(REFUSED);
      expect(await call('POST', 'create-hoa', cookie, claims)).toEqual(REFUSED);
      expect(await call('GET', `hoa?hoaId=${hoaB.hoaId}&role=hoa_admin`, cookie, claims)).toEqual({
        status: 200,
        body: { hoaId: hoaA.hoaId },
      });
    });
  });

  describe('a Product Owner', () => {
    it('may do Product Owner actions, and belongs to no HOA', async () => {
      const { cookie } = await signUpProductOwner('Sam Navarro');

      expect(await call('POST', 'create-hoa', cookie)).toEqual({
        status: 201,
        body: { done: true },
      });
      expect(await call('GET', 'hoa', cookie)).toEqual(REFUSED);
      expect(await call('POST', 'admin-action', cookie)).toEqual(REFUSED);
    });
  });

  describe('an account whose membership is not active', () => {
    it.each(['pending', 'rejected', 'removed', 'expired'] as const)(
      'is refused all HOA data while %s, and can still reach its own waiting page',
      async (status) => {
        const { cookie, accountId } = await signUpWithMembership('Ben Santos', 'hoa_admin', status);

        expect(await call('GET', 'hoa', cookie)).toEqual(REFUSED);
        expect(await call('POST', 'admin-action', cookie)).toEqual(REFUSED);
        expect(await call('GET', 'me', cookie)).toEqual({
          status: 200,
          body: { accountId, isProductOwner: false, locked: false },
        });
      },
    );

    it('is refused all HOA data with no membership at all', async () => {
      const { cookie } = await signUp('Tess Garcia');

      expect(await call('GET', 'hoa', cookie)).toEqual(REFUSED);
    });
  });

  describe('a locked account', () => {
    it('is refused everything until the lockout ends', async () => {
      const admin = await signUpWithMembership('Maria Lim', 'hoa_admin', 'active');
      const owner = await signUpProductOwner('Sam Navarro');
      await db.update(accounts).set({ lockedUntil: sql`now() + interval '15 minutes'` });

      expect(await call('GET', 'hoa', admin.cookie)).toEqual(REFUSED);
      expect(await call('POST', 'admin-action', admin.cookie)).toEqual(REFUSED);
      expect(await call('GET', 'me', admin.cookie)).toEqual(REFUSED);
      expect(await call('POST', 'create-hoa', owner.cookie)).toEqual(REFUSED);

      await db.update(accounts).set({ lockedUntil: sql`now() - interval '1 second'` });

      expect((await call('GET', 'hoa', admin.cookie)).status).toBe(200);
      expect((await call('POST', 'create-hoa', owner.cookie)).status).toBe(201);
    });
  });

  describe('a route that declares no rule', () => {
    it('is refused even for an HOA Admin and a Product Owner', async () => {
      const admin = await signUpWithMembership('Maria Lim', 'hoa_admin', 'active');
      const owner = await signUpProductOwner('Sam Navarro');

      expect(await call('GET', 'forgotten', admin.cookie)).toEqual(REFUSED);
      expect(await call('GET', 'forgotten', owner.cookie)).toEqual(REFUSED);
    });
  });

  describe('a request that changes data', () => {
    it('is refused when it comes from another site or names no site, even with a valid session', async () => {
      const { cookie } = await signUpWithMembership('Maria Lim', 'hoa_admin', 'active');

      expect(
        await call('POST', 'admin-action', cookie, { origin: 'https://evil.example' }),
      ).toEqual(REFUSED);
      const noOrigin = await fetch(`${baseUrl}/probe/admin-action`, {
        method: 'POST',
        headers: { cookie },
      });
      expect(noOrigin.status).toBe(403);
    });

    it('is not needed for a request that only reads', async () => {
      const { cookie } = await signUpWithMembership('Maria Lim', 'hoa_admin', 'active');

      const response = await fetch(`${baseUrl}/probe/hoa`, { headers: { cookie } });

      expect(response.status).toBe(200);
    });
  });

  it('gives each caller their own HOA', async () => {
    const adminA = await signUpWithMembership('Maria Lim', 'hoa_admin', 'active', hoaA);
    const adminB = await signUpWithMembership('Liza Tan', 'hoa_admin', 'active', hoaB);

    expect((await call('GET', 'hoa', adminA.cookie)).body).toEqual({ hoaId: hoaA.hoaId });
    expect((await call('GET', 'hoa', adminB.cookie)).body).toEqual({ hoaId: hoaB.hoaId });
  });

  it('answers an address that has no route without saying more than that', async () => {
    const response = await fetch(`${baseUrl}/no-such-route`);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      code: 'not_found',
      message: 'Cannot GET /no-such-route',
    });
  });
});
