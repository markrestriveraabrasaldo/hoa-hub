import { and, desc, eq, ne } from 'drizzle-orm';
import { auditEntries, memberships } from './auth.schema.js';
import type { Transaction } from './hoa-scope.js';

/** The actions add-auth writes to the audit trail. */
export const AUDIT_ACTIONS = {
  accountLockedOut: 'account_locked_out',
  signInCodeSetUp: 'sign_in_code_set_up',
  signInCodeLocked: 'sign_in_code_locked',
  signInCodeTurnedOff: 'sign_in_code_turned_off',
  passwordReset: 'password_reset',
  inviteSent: 'invite_sent',
  inviteAccepted: 'invite_accepted',
  memberApproved: 'member_approved',
  memberRejected: 'member_rejected',
  residencyChanged: 'residency_changed',
  memberRemoved: 'member_removed',
  detailsErased: 'details_erased',
  contactDetailsChanged: 'contact_details_changed',
  supportMembersViewed: 'support_members_viewed',
  supportMemberViewed: 'support_member_viewed',
} as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS];

/** Who may open every HOA (add-product-owners). These belong to no HOA, and only Product Owners see them. */
export const PRODUCT_OWNER_AUDIT_ACTIONS = {
  firstProductOwnerAdded: 'first_product_owner_added',
  productOwnerInvited: 'product_owner_invited',
  productOwnerInviteCancelled: 'product_owner_invite_cancelled',
  productOwnerJoined: 'product_owner_joined',
  productOwnerRemoved: 'product_owner_removed',
} as const;
export type ProductOwnerAuditAction =
  (typeof PRODUCT_OWNER_AUDIT_ACTIONS)[keyof typeof PRODUCT_OWNER_AUDIT_ACTIONS];

/** The switches of an HOA (add-hoa-features). Kept apart from the HOA's own trail: its admins are not told. `details` has the `feature`. */
export const FEATURE_AUDIT_ACTIONS = {
  turnedOn: 'hoa_feature_turned_on',
  turnedOff: 'hoa_feature_turned_off',
} as const;

/** An unused HOA was deleted. It has no trail of its own any more, so the entry belongs to nobody. */
export const HOA_DELETED = 'hoa_deleted';

/** The same, for estates, villages and phases (add-gate-pass, Decision 13). `details` has the `area` by name. */
export const AREA_AUDIT_ACTIONS = {
  estateCreated: 'estate_created',
  villageCreated: 'village_created',
  phaseCreated: 'phase_created',
  linked: 'area_linked',
  unlinked: 'area_unlinked',
  estateDeleted: 'estate_deleted',
  villageDeleted: 'village_deleted',
  phaseDeleted: 'phase_deleted',
} as const;
export type AreaAuditAction = (typeof AREA_AUDIT_ACTIONS)[keyof typeof AREA_AUDIT_ACTIONS];

/**
 * Records something that happened to an account while nobody was signed in,
 * such as a lockout, in the audit trail of the HOA or estate the account belongs
 * to (design Decision 10). An account with neither, such as a Product Owner's,
 * gets an entry that belongs to nobody.
 *
 * `tx` must be a transaction across all HOAs (`HoaScope.runAcrossHoas`): the
 * account's HOA is what is being looked up.
 */
export async function recordAccountEvent(
  tx: Transaction,
  event: {
    readonly action: AuditAction;
    readonly accountId: number;
    /** Who did it. Empty when nobody who was signed in caused it. */
    readonly actorAccountId: number | null;
  },
): Promise<void> {
  const [membership] = await tx
    .select({ hoaId: memberships.hoaId, estateId: memberships.estateId })
    .from(memberships)
    .where(and(eq(memberships.accountId, event.accountId), ne(memberships.status, 'removed')))
    // Someone whose request was rejected or expired may have signed up again. The newest one counts.
    .orderBy(desc(memberships.id))
    .limit(1);
  await tx.insert(auditEntries).values({
    hoaId: membership?.hoaId ?? null,
    estateId: membership?.estateId ?? null,
    actorAccountId: event.actorAccountId,
    action: event.action,
    targetType: 'account',
    targetId: event.accountId,
  });
}
