import { eq, exists, gte, type SQL, sql } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';
import { memberships } from './auth.schema.js';
import type { Caller } from './caller.js';
import type { HoaData } from './hoa-scope.js';

/**
 * Whether something was made while the caller belonged to the HOA. It counts
 * from the approval, not from the request, so a new owner sees nothing of the
 * people before them (manual-payment spec, "Receipt and payment privacy"; the same goes for
 * their visitors).
 */
export function sinceTheyJoined(data: HoaData, { membership }: Caller, madeAt: PgColumn): SQL {
  return exists(
    data.tx
      .select({ id: memberships.id })
      .from(memberships)
      .where(
        data.owns(
          memberships,
          eq(memberships.id, membership?.id ?? 0),
          gte(madeAt, sql`coalesce(${memberships.joinedAt}, ${memberships.createdAt})`),
        ),
      ),
  );
}
