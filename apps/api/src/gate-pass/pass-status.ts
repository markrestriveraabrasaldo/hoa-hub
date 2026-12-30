import { and, gt, or, eq, type SQL, sql } from 'drizzle-orm';
import { type PassStatus, type PassType, passes } from './gate-pass.schema.js';

/**
 * Until when an admin can approve a pass: its start. One for household staff
 * goes on for months, so it can be approved until its end.
 */
export const approvableUntil = sql<Date>`CASE WHEN ${passes.type} = 'staff' THEN ${passes.endsAt} ELSE ${passes.startsAt} END`;

/** What a pass is at this moment. Its times count at once, whatever is stored. */
export function statusAt(
  {
    type,
    status,
    startsAt,
    endsAt,
  }: {
    readonly type: PassType;
    readonly status: PassStatus;
    readonly startsAt: Date;
    readonly endsAt: Date;
  },
  now: Date,
): PassStatus {
  if (status === 'waiting_approval' && (type === 'staff' ? endsAt : startsAt) <= now) {
    return 'not_approved';
  }
  return status === 'active' && endsAt <= now ? 'ended' : status;
}

/** `statusAt` in a query: passes that are active or still wait for approval. */
export function isUsable(now: Date): SQL {
  const usable = or(
    and(eq(passes.status, 'active'), gt(passes.endsAt, now)),
    and(eq(passes.status, 'waiting_approval'), gt(approvableUntil, now)),
  );
  return usable ?? sql`false`;
}
