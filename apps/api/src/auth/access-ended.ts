import { and, desc, eq, inArray, isNotNull } from 'drizzle-orm';
import { accounts, memberships } from './auth.schema.js';
import type { Transaction } from './hoa-scope.js';

/**
 * True when the last HOA of this person has removed them and they have not
 * asked to come back: no place is active or waiting, and a removal is the last
 * thing that happened to any of them (sign-in spec, "Removed account"). A
 * request may have been rejected before it.
 * The same for a Product Owner whom another one removed, and who has no membership.
 *
 * `tx` must be a transaction across all HOAs: this is asked before the server
 * knows which HOA applies.
 */
export async function accessHasEnded(tx: Transaction, accountId: number): Promise<boolean> {
  const [last] = await tx
    .select({ status: memberships.status })
    .from(memberships)
    .where(eq(memberships.accountId, accountId))
    .orderBy(
      desc(inArray(memberships.status, ['active', 'pending'])),
      desc(memberships.updatedAt),
      desc(memberships.id),
    )
    .limit(1);
  if (last !== undefined) {
    return last.status === 'removed';
  }
  const removed = await tx.$count(
    accounts,
    and(eq(accounts.id, accountId), isNotNull(accounts.productOwnerUntil)),
  );
  return removed > 0;
}
