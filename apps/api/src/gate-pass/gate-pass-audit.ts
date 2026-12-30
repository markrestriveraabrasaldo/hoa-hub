import { auditEntries } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import type { HoaData, OwnerData } from '../auth/hoa-scope.js';
import type { PassType, RefusalReason } from './gate-pass.schema.js';

/** The actions add-gate-pass writes to the audit trail (design Decision 13). `details` has the `gate` by name. */
export const GATE_AUDIT_ACTIONS = {
  created: 'gate_created',
  /** `details` also has the name it had, as `from`. */
  renamed: 'gate_renamed',
  /** `details` also has the `kind` it now is. */
  kindChanged: 'gate_kind_changed',
  /** `details` also has the names of the areas that were `added` and `removed`. */
  coverageChanged: 'gate_coverage_changed',
  /** A guard may work at the gate. The entry is about the guard. */
  guardAssigned: 'guard_assigned',
  guardUnassigned: 'guard_unassigned',
} as const;
export type GateAuditAction = (typeof GATE_AUDIT_ACTIONS)[keyof typeof GATE_AUDIT_ACTIONS];

/** Records what the caller did to a gate, in the transaction that does it. */
export async function recordGateEvent(
  { tx, owner }: OwnerData,
  caller: Caller,
  action: GateAuditAction,
  target: { readonly gateId: number } | { readonly accountId: number },
  // Names as they were then, so the trail reads the same later.
  details: { readonly gate: string } & Readonly<Record<string, string | readonly string[]>>,
): Promise<void> {
  await tx.insert(auditEntries).values({
    ...owner,
    actorAccountId: caller.accountId,
    action,
    details,
    ...('gateId' in target
      ? { targetType: 'gate', targetId: target.gateId }
      : { targetType: 'account', targetId: target.accountId }),
  });
}

/** What admins do about passes. No entry has a visitor in it: those details are erased later, and the trail is not. */
export const PASS_AUDIT_ACTIONS = {
  /** About the lot. `details` has the `type` of the pass. */
  approved: 'pass_approved',
  rejected: 'pass_rejected',
  cancelled: 'pass_cancelled',
  /** Only of household staff, by the person who made the pass. */
  paused: 'pass_paused',
  resumed: 'pass_resumed',
  /** About the lot. `details` has how many active passes its members could have, as `from`, and now can, as `to`. */
  limitChanged: 'pass_limit_changed',
  /** About the HOA. `details` has the types that now need approval, as `added`, and those that no longer do, as `removed`. */
  approvalChanged: 'pass_approval_changed',
} as const;
export type PassAuditAction = (typeof PASS_AUDIT_ACTIONS)[keyof typeof PASS_AUDIT_ACTIONS];

/**
 * Records that a guard refused entry, in the trail of whoever owns the gate.
 * Not what the guard wrote: that can say something about the visitor.
 */
export async function recordRefusal(
  { tx, owner }: OwnerData,
  caller: Caller,
  gateId: number,
  details: {
    readonly passId: number;
    readonly type: PassType;
    readonly gate: string;
    readonly reason: RefusalReason;
  },
): Promise<void> {
  await tx.insert(auditEntries).values({
    ...owner,
    actorAccountId: caller.accountId,
    action: 'pass_refused',
    targetType: 'gate',
    targetId: gateId,
    details,
  });
}

/** Records that an admin entered a visit from the paper logbook, in the trail of whoever owns the gate. Not who came. */
export async function recordLogbookVisit(
  { tx, owner }: OwnerData,
  caller: Caller,
  gateId: number,
  details: {
    readonly entryId: number;
    readonly gate: string;
    readonly lot: string;
    readonly day: string;
  },
): Promise<void> {
  await tx.insert(auditEntries).values({
    ...owner,
    actorAccountId: caller.accountId,
    action: 'logbook_visit_added',
    targetType: 'gate',
    targetId: gateId,
    details,
  });
}

/** Records that a Product Owner looked at one page of the HOA's gate log. */
export async function recordGateLogViewed(
  { tx, hoaId }: HoaData,
  caller: Caller,
  details: { readonly day: string; readonly page: number },
): Promise<void> {
  await tx.insert(auditEntries).values({
    hoaId,
    actorAccountId: caller.accountId,
    action: 'support_gate_log_viewed',
    targetType: 'hoa',
    targetId: hoaId,
    details,
  });
}

/** Records what the caller decided about a pass, or about all of them, in the transaction that does it. */
export async function recordPassEvent(
  { tx, hoaId }: HoaData,
  caller: Caller,
  action: PassAuditAction,
  details: Readonly<Record<string, string | number | readonly string[]>>,
  lotId?: number,
): Promise<void> {
  await tx.insert(auditEntries).values({
    hoaId,
    actorAccountId: caller.accountId,
    action,
    targetType: lotId === undefined ? 'hoa' : 'lot',
    targetId: lotId ?? hoaId,
    details,
  });
}
