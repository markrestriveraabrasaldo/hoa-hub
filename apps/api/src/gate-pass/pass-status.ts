import { and, gt, or, eq, type SQL, sql } from 'drizzle-orm';
import { type PassStatus, passes } from './gate-pass.schema.js';

/** What a pass is at this moment. Its times count at once, whatever is stored. */
export function statusAt(
  {
    status,
    startsAt,
    endsAt,
  }: { readonly status: PassStatus; readonly startsAt: Date; readonly endsAt: Date },
  now: Date,
): PassStatus {
  if (status === 'waiting_approval' && startsAt <= now) {
    return 'not_approved';
  }
  return status === 'active' && endsAt <= now ? 'ended' : status;
}

/** `statusAt` in a query: passes that are active or still wait for approval. */
export function isUsable(now: Date): SQL {
  const usable = or(
    and(eq(passes.status, 'active'), gt(passes.endsAt, now)),
    and(eq(passes.status, 'waiting_approval'), gt(passes.startsAt, now)),
  );
  return usable ?? sql`false`;
}
