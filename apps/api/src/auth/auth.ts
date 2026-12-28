import { betterAuth } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { eq, sql } from 'drizzle-orm';
import type { AppConfig } from '../config/app-config.js';
import type { Database } from '../database/database.js';
import { accountCredentials, accounts, linkTokens, memberships, sessions } from './auth.schema.js';
import { runAcrossHoas } from './hoa-scope.js';
import { hashPassword, verifyPassword } from './password-hashing.js';
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  PASSWORD_PROBLEM_MESSAGES,
  passwordProblem,
} from './password-rules.js';
import { SESSION_DAYS } from './session-limits.js';

/** Injection token: `@Inject(AUTH) private readonly auth: Auth`. */
export const AUTH = Symbol('AUTH');

export type Auth = ReturnType<typeof createAuth>;

/**
 * Sets up the auth library on our own tables. This is the base that the
 * sign-in tasks (section 3 of add-auth) build on: it stores accounts,
 * password hashes, sessions and link tokens, and exposes no route yet.
 */
export function createAuth(db: Database, config: AppConfig) {
  return betterAuth({
    appName: 'HOA Hub',
    baseURL: config.appUrl,
    basePath: '/api/auth',
    secret: config.authSecret,
    telemetry: { enabled: false },

    // Our table and column names, mapped to the names the library uses.
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema: {
        user: accounts,
        account: accountCredentials,
        session: sessions,
        verification: linkTokens,
      },
    }),
    account: {
      fields: { userId: 'accountId', accountId: 'providerAccountId', password: 'passwordHash' },
    },
    session: {
      fields: { userId: 'accountId' },
      // 30 days from the sign-in, and not moved by use. `SessionLimits` adds
      // the idle limit for admins (sign-in spec, "Session limits").
      expiresIn: SESSION_DAYS * 24 * 60 * 60,
      disableSessionRefresh: true,
    },
    user: {
      additionalFields: {
        phone: { type: 'string', required: false },
        // Never taken from a form (design Decision 3).
        isProductOwner: { type: 'boolean', required: false, defaultValue: false, input: false },
      },
    },
    // Only a hash of a link's token is stored (Decision 7).
    verification: { storeIdentifier: 'hashed' },

    advanced: {
      // The database numbers the rows (DB-4).
      database: { generateId: 'serial' },
      // No proposal stores a network address.
      ipAddress: { disableIpTracking: true },
    },
    databaseHooks: {
      session: {
        create: {
          before: async (session) => {
            // Checked here, where every way of signing in ends up, so a removed
            // person gets no session by password or by Google.
            if (await accessHasEnded(db, Number(session.userId))) {
              throw new APIError('FORBIDDEN', { code: ACCESS_ENDED });
            }
            // No proposal stores a network address or a browser name.
            return { data: { ...session, ipAddress: null, userAgent: null } };
          },
        },
      },
    },

    hooks: { before: checkNewPassword },
    emailAndPassword: {
      enabled: true,
      // Signing up does not sign anyone in, and an unverified email cannot sign in.
      requireEmailVerification: true,
      // The hook above gives the message. These are the library's own backstop.
      minPasswordLength: MIN_PASSWORD_LENGTH,
      maxPasswordLength: MAX_PASSWORD_LENGTH,
      // Argon2id in place of the library's default (SEC-4).
      password: {
        hash: hashPassword,
        verify: ({ hash, password }) => verifyPassword(hash, password),
      },
    },
  });
}

/** Where a new password arrives, and the field that holds it. */
const NEW_PASSWORD_FIELDS: Readonly<Record<string, string>> = {
  '/sign-up/email': 'password',
  '/reset-password': 'newPassword',
  '/change-password': 'newPassword',
  '/set-password': 'newPassword',
};

/**
 * Refuses a new password that breaks the rules, before anything is stored
 * (sign-in spec, "Password rules"). It runs wherever a password is set:
 * sign-up, reset and change.
 */
const checkNewPassword = createAuthMiddleware((ctx) => {
  const field = NEW_PASSWORD_FIELDS[ctx.path];
  const body: unknown = ctx.body;
  if (field === undefined || body === null || typeof body !== 'object' || !(field in body)) {
    return Promise.resolve();
  }
  const password: unknown = Reflect.get(body, field);
  const problem = typeof password === 'string' ? passwordProblem(password) : undefined;
  if (problem !== undefined) {
    throw new APIError('BAD_REQUEST', {
      code: `PASSWORD_${problem.toUpperCase()}`,
      message: PASSWORD_PROBLEM_MESSAGES[problem],
    });
  }
  return Promise.resolve();
});

/** The code on the error a removed person gets when a session would have been created. */
export const ACCESS_ENDED = 'ACCESS_ENDED';

/**
 * True when an HOA has removed this person and they have not joined again:
 * they have memberships, and every one of them is removed (sign-in spec,
 * "Removed account").
 */
async function accessHasEnded(db: Database, accountId: number): Promise<boolean> {
  // Not about one HOA: it is asked before the server knows which HOA applies.
  const [row] = await runAcrossHoas(db, (tx) =>
    tx
      .select({
        total: sql<number>`count(*)::int`,
        live: sql<number>`(count(*) FILTER (WHERE ${memberships.status} <> 'removed'))::int`,
      })
      .from(memberships)
      .where(eq(memberships.accountId, accountId)),
  );
  return row !== undefined && row.total > 0 && row.live === 0;
}
