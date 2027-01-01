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
  passwordChanged: 'password_changed',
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

/** What only an admin has. The trail of an HOA where they are a resident says nothing of it. */
const ONLY_OF_ADMINS: ReadonlySet<AuditAction> = new Set<AuditAction>([
  AUDIT_ACTIONS.signInCodeSetUp,
  AUDIT_ACTIONS.signInCodeLocked,
  AUDIT_ACTIONS.signInCodeTurnedOff,
]);

/**
 * Records something that happened to an account and not in an HOA, such as a
 * lockout or a new password. Each HOA where the person has an active place gets
 * an entry of its own, and none names another (add-second-hoa, Decision 13).
 * An entry about a sign-in code goes only to where they are an admin: a
 * resident has none, so it would say that they are an admin somewhere else.
 *
 * Without an active place it goes to the HOA of their newest request. An
 * account with neither, such as a Product Owner's, gets an entry that belongs
 * to nobody.
 *
 * `tx` must be a transaction across all HOAs (`HoaScope.runAcrossHoas`): the
 * account's HOAs are what is being looked up.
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
  const places = await tx
    .select({
      hoaId: memberships.hoaId,
      estateId: memberships.estateId,
      role: memberships.role,
      status: memberships.status,
    })
    .from(memberships)
    .where(and(eq(memberships.accountId, event.accountId), ne(memberships.status, 'removed')))
    // Someone whose request was rejected or expired may have signed up again. The newest one counts.
    .orderBy(desc(memberships.id));
  const active = places.filter(({ status }) => status === 'active');
  const told = ONLY_OF_ADMINS.has(event.action)
    ? active.filter(({ role }) => role === 'hoa_admin' || role === 'estate_admin')
    : active.length > 0
      ? active
      : places.slice(0, 1);
  const owners = told.map(({ hoaId, estateId }) => ({ hoaId, estateId }));
  await tx.insert(auditEntries).values(
    (owners.length > 0 ? owners : [{ hoaId: null, estateId: null }]).map((owner) => ({
      ...owner,
      actorAccountId: event.actorAccountId,
      action: event.action,
      targetType: 'account',
      targetId: event.accountId,
    })),
  );
}
