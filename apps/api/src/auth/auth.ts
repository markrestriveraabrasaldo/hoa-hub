import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import type { AppConfig } from '../config/app-config.js';
import type { Database } from '../database/database.js';
import { accountCredentials, accounts, linkTokens, sessions } from './auth.schema.js';
import { hashPassword, verifyPassword } from './password-hashing.js';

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
    session: { fields: { userId: 'accountId' } },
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
          // No proposal stores a network address or a browser name.
          before: (session) =>
            Promise.resolve({ data: { ...session, ipAddress: null, userAgent: null } }),
        },
      },
    },

    emailAndPassword: {
      enabled: true,
      // Argon2id in place of the library's default (SEC-4).
      password: {
        hash: hashPassword,
        verify: ({ hash, password }) => verifyPassword(hash, password),
      },
    },
  });
}
