import { auditEntries } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import type { HoaData } from '../auth/hoa-scope.js';

/** The actions add-map writes to the audit trail (design Decision 12). */
export const MAP_AUDIT_ACTIONS = {
  /** Someone started to edit after another editor left the map open and idle. */
  editingTakenOver: 'map_editing_taken_over',
  /** A Product Owner changed the draft. Written once each time they edit, not for every save. */
  editedBySupport: 'map_edited_by_support',
} as const;
export type MapAuditAction = (typeof MAP_AUDIT_ACTIONS)[keyof typeof MAP_AUDIT_ACTIONS];

/** Records what the caller did, in the transaction that does it. */
export async function recordMapEvent(
  { tx, hoaId }: HoaData,
  caller: Caller,
  action: MapAuditAction,
  /** The person it was about. Left out, it was about the HOA's map. */
  aboutAccountId?: number,
): Promise<void> {
  await tx.insert(auditEntries).values({
    hoaId,
    actorAccountId: caller.accountId,
    action,
    ...(aboutAccountId === undefined
      ? { targetType: 'hoa', targetId: hoaId }
      : { targetType: 'account', targetId: aboutAccountId }),
  });
}
