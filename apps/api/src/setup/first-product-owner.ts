import { desc, eq, or } from 'drizzle-orm';
import { PRODUCT_OWNER_AUDIT_ACTIONS } from '../auth/audit.js';
import { accounts, auditEntries } from '../auth/auth.schema.js';
import { runAcrossHoas } from '../auth/hoa-scope.js';
import type { FirstProductOwner } from '../config/app-config.js';
import type { Database } from '../database/database.js';

export type FirstProductOwnerResult = 'added' | 'already_there' | 'email_in_use';

/**
 * Adds the first Product Owner, whom no page can sign up (add-auth design,
 * "Migration Plan"). It does nothing once there is one, so it is safe to run
 * at every start.
 *
 * The account has no password. Its owner sets one with "Forgot password",
 * through a link only their inbox receives, so nobody else ever knows it. An
 * account that already uses the email is left alone: it may be someone who
 * signed up with an address that is not theirs.
 */
export async function addFirstProductOwner(
  db: Database,
  { name, email }: FirstProductOwner,
): Promise<FirstProductOwnerResult> {
  const [existing] = await db
    .select({ isProductOwner: accounts.isProductOwner })
    .from(accounts)
    .where(or(eq(accounts.isProductOwner, true), eq(accounts.email, email)))
    .orderBy(desc(accounts.isProductOwner))
    .limit(1);
  if (existing !== undefined) {
    return existing.isProductOwner ? 'already_there' : 'email_in_use';
  }
  return runAcrossHoas(db, async (tx) => {
    const [added] = await tx
      .insert(accounts)
      .values({ name, email, emailVerified: true, isProductOwner: true })
      .onConflictDoNothing({ target: accounts.email })
      .returning({ id: accounts.id });
    if (added === undefined) {
      return 'email_in_use';
    }
    await tx.insert(auditEntries).values({
      action: PRODUCT_OWNER_AUDIT_ACTIONS.firstProductOwnerAdded,
      targetType: 'account',
      targetId: added.id,
    });
    return 'added';
  });
}
