import { eq } from 'drizzle-orm';
import { accounts } from '../src/auth/auth.schema.js';
import type { Auth } from '../src/auth/auth.js';
import type { Database } from '../src/database/database.js';

/** The password every account made by these helpers has. Made up, and not on the common list. */
export const TEST_PASSWORD = 'made-up-test-password';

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
  return { accountId, email };
}

/** Signs in and gives back the `Cookie` header a browser would send from then on. */
export async function signInCookie(auth: Auth, email: string): Promise<string> {
  const { headers } = await auth.api.signInEmail({
    body: { email, password: TEST_PASSWORD },
    returnHeaders: true,
  });
  return headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ');
}
