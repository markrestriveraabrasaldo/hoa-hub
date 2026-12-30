import { and, eq } from 'drizzle-orm';
import type { Database } from '../database/database.js';
import { accountCredentials } from './auth.schema.js';
import type { Transaction } from './hoa-scope.js';

/** How a password is marked in `account_credentials`. The auth library's own word. */
export const PASSWORD_CREDENTIAL = 'credential';
/** The same for a link to a Google account. */
export const GOOGLE_CREDENTIAL = 'google';

function passwordOf(accountId: number) {
  return and(
    eq(accountCredentials.ownerAccountId, accountId),
    eq(accountCredentials.providerId, PASSWORD_CREDENTIAL),
  );
}

/** The stored hash, or nothing for an account that only signs in with Google. */
export async function findPasswordHash(
  db: Database,
  accountId: number,
): Promise<string | undefined> {
  const [row] = await db
    .select({ passwordHash: accountCredentials.passwordHash })
    .from(accountCredentials)
    .where(passwordOf(accountId))
    .limit(1);
  return row?.passwordHash ?? undefined;
}

/** Replaces the stored hash, or adds one to an account that has no password yet. */
export async function savePasswordHash(
  tx: Transaction,
  accountId: number,
  passwordHash: string,
): Promise<void> {
  await tx
    .insert(accountCredentials)
    .values({
      ownerAccountId: accountId,
      providerId: PASSWORD_CREDENTIAL,
      providerAccountId: String(accountId),
      passwordHash,
    })
    .onConflictDoUpdate({
      target: [accountCredentials.providerId, accountCredentials.providerAccountId],
      set: { passwordHash, updatedAt: new Date() },
    });
}
