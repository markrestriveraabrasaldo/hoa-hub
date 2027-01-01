import { and, desc, eq, isNotNull } from 'drizzle-orm';
import { accounts, memberships } from './auth.schema.js';
import type { Transaction } from './hoa-scope.js';

/**
 * True when an HOA has removed this person and they have not asked to come
 * back: the newest of their memberships is a removed one (sign-in spec,
 * "Removed account"). An older one may be a request that was once rejected.
 * The same for a Product Owner whom another one removed, and who has no membership.
 *
 * `tx` must be a transaction across all HOAs: this is asked before the server
 * knows which HOA applies.
 */
export async function accessHasEnded(tx: Transaction, accountId: number): Promise<boolean> {
  const [newest] = await tx
    .select({ status: memberships.status })
    .from(memberships)
    .where(eq(memberships.accountId, accountId))
    .orderBy(desc(memberships.id))
    .limit(1);
  if (newest !== undefined) {
    return newest.status === 'removed';
  }
  const removed = await tx.$count(
    accounts,
    and(eq(accounts.id, accountId), isNotNull(accounts.productOwnerUntil)),
  );
  return removed > 0;
}
