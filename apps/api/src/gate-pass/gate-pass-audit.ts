import { auditEntries } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import type { OwnerData } from '../auth/hoa-scope.js';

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
