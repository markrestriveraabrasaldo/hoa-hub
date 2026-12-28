import { eq, sql } from 'drizzle-orm';
import { memberships } from './auth.schema.js';
import type { Transaction } from './hoa-scope.js';

/**
 * True when an HOA has removed this person: they have memberships, and every
 * one of them is removed (sign-in spec, "Removed account").
 *
 * `tx` must be a transaction across all HOAs: this is asked before the server
 * knows which HOA applies.
 */
export async function accessHasEnded(tx: Transaction, accountId: number): Promise<boolean> {
  const [row] = await tx
    .select({
      total: sql<number>`count(*)::int`,
      live: sql<number>`(count(*) FILTER (WHERE ${memberships.status} <> 'removed'))::int`,
    })
    .from(memberships)
    .where(eq(memberships.accountId, accountId));
  return row !== undefined && row.total > 0 && row.live === 0;
}
