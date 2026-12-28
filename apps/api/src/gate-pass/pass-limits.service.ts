import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { lots, memberships } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import { type HoaData, HoaScope } from '../auth/hoa-scope.js';
import { UnauthenticatedError } from '../errors/app-errors.js';
import { PASS_AUDIT_ACTIONS, recordPassEvent } from './gate-pass-audit.js';
import { TooManyActivePassesError } from './gate-pass-errors.js';
import { lotPassLimits, passes, USUAL_PASS_LIMIT } from './gate-pass.schema.js';
import { isUsable } from './pass-status.js';

export interface PassLimit {
  readonly activePasses: number;
}

/** How many active passes each member of a lot can have (passes spec, "Active pass limit"). */
@Injectable()
export class PassLimitsService {
  constructor(private readonly scope: HoaScope) {}

  /** Passes that are over a lower limit stay. Their members can make no new ones until enough of them end. */
  change(caller: Caller, lotId: number, { activePasses }: PassLimit): Promise<void> {
    return this.scope.runFor(caller, async (data) => {
      await data.get(lots, lotId);
      await data.tx
        .insert(lotPassLimits)
        .values({ hoaId: data.hoaId, lotId, activePasses: USUAL_PASS_LIMIT })
        .onConflictDoNothing();
      const ofLot = data.owns(lotPassLimits, eq(lotPassLimits.lotId, lotId));
      // Locked, so that the audit trail has the right change when two admins save at once.
      const [before] = await data.tx
        .select({ activePasses: lotPassLimits.activePasses })
        .from(lotPassLimits)
        .where(ofLot)
        .for('update');
      const from = before?.activePasses ?? USUAL_PASS_LIMIT;
      if (from === activePasses) {
        return;
      }
      await data.tx.update(lotPassLimits).set({ activePasses, updatedAt: new Date() }).where(ofLot);
      await recordPassEvent(
        data,
        caller,
        PASS_AUDIT_ACTIONS.limitChanged,
        { from, to: activePasses },
        lotId,
      );
    });
  }
}

/** How many active passes each member of the lot can have. */
export async function activeLimitOf(data: HoaData, lotId: number): Promise<number> {
  const [limit] = await data.tx
    .select({ activePasses: lotPassLimits.activePasses })
    .from(lotPassLimits)
    .where(data.owns(lotPassLimits, eq(lotPassLimits.lotId, lotId)));
  return limit?.activePasses ?? USUAL_PASS_LIMIT;
}

/** How many active passes the caller has for the lot. */
export function activePassesOf(
  data: HoaData,
  { accountId }: Caller,
  lotId: number,
  now: Date,
): Promise<number> {
  return data.tx.$count(
    passes,
    data.owns(
      passes,
      eq(passes.lotId, lotId),
      eq(passes.createdByAccountId, accountId),
      isUsable(now),
    ),
  );
}

/**
 * Holds the caller's place in the HOA until the pass is saved. So of two passes
 * sent at once the second counts the first, and a removal at this moment waits
 * and cancels the pass, or was first and nothing is saved.
 */
export async function holdPlace(data: HoaData, caller: Caller): Promise<void> {
  const held = await data.tx
    .select({ id: memberships.id })
    .from(memberships)
    .where(
      data.owns(
        memberships,
        eq(memberships.id, caller.membership?.id ?? 0),
        eq(memberships.status, 'active'),
      ),
    )
    .for('no key update');
  if (held.length === 0) {
    throw new UnauthenticatedError();
  }
}

/** Call `holdPlace` first. Refuses a new pass to a member who has as many as they can have. */
export async function keepToLimit(
  data: HoaData,
  caller: Caller,
  lotId: number,
  now: Date,
): Promise<void> {
  const active = await activePassesOf(data, caller, lotId, now);
  if (active >= (await activeLimitOf(data, lotId))) {
    throw new TooManyActivePassesError(active);
  }
}
