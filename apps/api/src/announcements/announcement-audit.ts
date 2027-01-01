import { auditEntries } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import type { HoaData } from '../auth/hoa-scope.js';

/** The actions add-announcements writes to the audit trail (design Decision 11). */
export const ANNOUNCEMENT_AUDIT_ACTIONS = {
  posted: 'announcement_posted',
  edited: 'announcement_edited',
  pinned: 'announcement_pinned',
  unpinned: 'announcement_unpinned',
  ended: 'announcement_ended',
  shownAgain: 'announcement_shown_again',
  deleted: 'announcement_deleted',
  supportViewed: 'support_announcements_viewed',
} as const;
export type AnnouncementAuditAction =
  (typeof ANNOUNCEMENT_AUDIT_ACTIONS)[keyof typeof ANNOUNCEMENT_AUDIT_ACTIONS];

/**
 * Records what the caller did with a post, in the transaction that does it.
 * The entry holds ids, for an Important post its day, and for one to some phases
 * or blocks what these are called. It never holds a title or a text.
 */
export async function recordAnnouncementEvent(
  { tx, hoaId }: HoaData,
  caller: Caller,
  action: AnnouncementAuditAction,
  announcementId: number | undefined,
  details: Readonly<Record<string, string | number | boolean>> = {},
): Promise<void> {
  await tx.insert(auditEntries).values({
    hoaId,
    actorAccountId: caller.accountId,
    action,
    targetType: announcementId === undefined ? 'hoa' : 'announcement',
    targetId: announcementId ?? hoaId,
    details,
  });
}
