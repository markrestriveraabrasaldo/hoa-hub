import { eq } from 'drizzle-orm';
import { accounts, signInCodes, trustedBrowsers } from '../src/auth/auth.schema.js';
import type { Auth } from '../src/auth/auth.js';
import { hashLinkToken } from '../src/auth/link-tokens.js';
import { BROWSER_COOKIE } from '../src/auth/sign-in-code.service.js';
import { loadAppConfig } from '../src/config/app-config.js';
import { SEED_BROWSER } from '../src/seed/seed-data.js';
import type { Database } from '../src/database/database.js';

/** The password every account made by these helpers has. Made up, and not on the common list. */
export const TEST_PASSWORD = 'made-up-test-password';

/** The app's secret in these tests, from `vitest.config.ts`. */
export const { authSecret: TEST_AUTH_SECRET } = loadAppConfig();

/** The browser of these tests. Every account made here trusts it, so an admin is not asked for a code. */
export const TRUSTED_COOKIE = `${BROWSER_COOKIE}=${SEED_BROWSER}`;

export interface TestAccount {
  readonly accountId: number;
  readonly email: string;
}

/** `Ana Reyes` becomes `ana.reyes@hoa-hub.test`, an address that can never receive mail. */
export function testEmail(name: string): string {
  return `${name.toLowerCase().replaceAll(' ', '.')}@hoa-hub.test`;
}

/**
 * Creates an account the way a sign-up does, then marks its email verified
 * unless told not to, and makes it a Product Owner if asked.
 */
export async function createAccount(
  auth: Auth,
  db: Database,
  name: string,
  options: { verified?: boolean; productOwner?: boolean } = {},
): Promise<TestAccount> {
  const email = testEmail(name);
  const { user } = await auth.api.signUpEmail({ body: { name, email, password: TEST_PASSWORD } });
  const accountId = Number(user.id);
  await db
    .update(accounts)
    .set({
      emailVerified: options.verified ?? true,
      isProductOwner: options.productOwner ?? false,
    })
    .where(eq(accounts.id, accountId));
  await trustBrowser(db, accountId);
  return { accountId, email };
}

/** Sets up a sign-in code that no test knows, and trusts the browser of the tests. */
export async function trustBrowser(db: Pick<Database, 'insert'>, accountId: number): Promise<void> {
  await db.insert(signInCodes).values({ accountId, secret: 'not a real secret' });
  await db.insert(trustedBrowsers).values({
    accountId,
    tokenHash: hashLinkToken(SEED_BROWSER),
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });
}

/** Signs in and gives back the `Cookie` header a browser would send from then on. */
export async function signInCookie(auth: Auth, email: string): Promise<string> {
  const { headers } = await auth.api.signInEmail({
    body: { email, password: TEST_PASSWORD },
    returnHeaders: true,
  });
  return [...headers.getSetCookie().map((value) => value.split(';')[0]), TRUSTED_COOKIE].join('; ');
}
