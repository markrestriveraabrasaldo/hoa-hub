import { Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { Caller } from '../auth/caller.js';
import { type HoaData, HoaScope } from '../auth/hoa-scope.js';
import { ForbiddenError, InvalidInputError, NotFoundError } from '../errors/app-errors.js';
import { PASS_AUDIT_ACTIONS, recordPassEvent } from './gate-pass-audit.js';
import { PassCheckedInError, PassClosedError, StaffPassFixedError } from './gate-pass-errors.js';
import { passes } from './gate-pass.schema.js';
import { statusAt } from './pass-status.js';
import { checkedTimes, instantOf } from './pass-times.js';
import { hasCheckedIn, seenBy } from './passes.service.js';

/** What to change. What is left out stays as it is. */
export interface PassChange {
  /** The time on a clock where the HOA is, such as `2026-12-29T14:00`. */
  readonly startsAt?: string | undefined;
  readonly endsAt?: string | undefined;
  readonly people?: number | undefined;
  readonly note?: string | null | undefined;
}

/** The person who made a pass, or an admin, changes or cancels it (passes spec, "Change or cancel a pass"). */
@Injectable()
export class PassChangesService {
  constructor(private readonly scope: HoaScope) {}

  async change(
    caller: Caller,
    passId: number,
    change: PassChange,
    now = new Date(),
  ): Promise<void> {
    await this.scope.runFor(caller, async (data) => {
      const pass = await lockOpen(data, caller, passId, now);
      if (pass.type === 'staff') {
        // An admin approved the days and the hours. Another plan is another pass.
        throw new StaffPassFixedError();
      }
      const startsAt =
        change.startsAt === undefined ? pass.startsAt : await instantOf(data, change.startsAt);
      const endsAt =
        change.endsAt === undefined ? pass.endsAt : await instantOf(data, change.endsAt);
      const { people = pass.people, note = pass.note } = change;
      const keepsStart = startsAt.getTime() === pass.startsAt.getTime();
      const keepsTimes = keepsStart && endsAt.getTime() === pass.endsAt.getTime();

      if (pass.hasCheckedIn) {
        if (!keepsTimes || note !== pass.note) {
          throw new PassCheckedInError();
        }
        if (people < pass.people) {
          throw new InvalidInputError([
            {
              field: 'people',
              message: 'The visitor has checked in, so this number can only go up.',
            },
          ]);
        }
      }
      // An admin approved it for the times it had.
      const waits =
        pass.status === 'waiting_approval' ||
        (pass.wasApproved && !keepsTimes && caller.membership?.role !== 'hoa_admin');
      if (!keepsTimes) {
        checkedTimes({ startsAt, endsAt }, { multiDay: pass.multiDay, waits, keepsStart }, now);
      }
      await data.tx
        .update(passes)
        .set({
          startsAt,
          endsAt,
          people,
          note,
          ...(waits
            ? { status: 'waiting_approval', reviewedByAccountId: null, reviewedAt: null }
            : {}),
          updatedAt: now,
        })
        .where(data.owns(passes, eq(passes.id, passId)));
    });
  }

  /** Household staff on a day off. The guard lets nobody in with a paused pass. */
  async pause(caller: Caller, passId: number, isPaused: boolean, now = new Date()): Promise<void> {
    await this.scope.runFor(caller, async (data) => {
      const pass = await lockOpen(data, caller, passId, now);
      if (pass.createdBy !== caller.accountId) {
        throw new ForbiddenError();
      }
      if (pass.type !== 'staff') {
        throw new NotFoundError();
      }
      if (isPaused === (pass.pausedAt !== null)) {
        // It is so already, after two presses or on another phone.
        return;
      }
      await data.tx
        .update(passes)
        .set({ pausedAt: isPaused ? now : null, updatedAt: now })
        .where(data.owns(passes, eq(passes.id, passId)));
      await recordPassEvent(
        data,
        caller,
        isPaused ? PASS_AUDIT_ACTIONS.paused : PASS_AUDIT_ACTIONS.resumed,
        { passId, type: pass.type },
        pass.lotId,
      );
    });
  }

  async cancel(caller: Caller, passId: number, now = new Date()): Promise<void> {
    await this.scope.runFor(caller, async (data) => {
      const pass = await lockOpen(data, caller, passId, now);
      // Household staff come for months, and the resident can stop that any day.
      if (pass.hasCheckedIn && pass.type !== 'staff') {
        throw new PassCheckedInError();
      }
      await data.tx
        .update(passes)
        .set({ status: 'cancelled', updatedAt: now })
        .where(data.owns(passes, eq(passes.id, passId)));
      // Of the other passes, only what an admin does is in the trail.
      if (pass.type === 'staff' || caller.membership?.role === 'hoa_admin') {
        await recordPassEvent(
          data,
          caller,
          PASS_AUDIT_ACTIONS.cancelled,
          { passId, type: pass.type },
          pass.lotId,
        );
      }
    });
  }
}

/** The pass, locked, if the caller may change it and it can still be used. */
async function lockOpen(data: HoaData, caller: Caller, passId: number, now: Date) {
  const mine = and(seenBy(data, caller), eq(passes.id, passId));
  // First the lock and then the visit, so that a check-in at this moment is not missed.
  const [locked] = await data.tx.select({ id: passes.id }).from(passes).where(mine).for('update');
  const [pass] = await data.tx
    .select({
      lotId: passes.lotId,
      createdBy: passes.createdByAccountId,
      type: passes.type,
      status: passes.status,
      startsAt: passes.startsAt,
      endsAt: passes.endsAt,
      multiDay: passes.multiDay,
      people: passes.people,
      note: passes.note,
      pausedAt: passes.pausedAt,
      reviewedAt: passes.reviewedAt,
      hasCheckedIn: hasCheckedIn(data),
    })
    .from(passes)
    .where(mine);
  if (locked === undefined || pass === undefined) {
    throw new NotFoundError();
  }
  // The others in the lot see the pass, but it is not theirs.
  if (pass.createdBy !== caller.accountId && caller.membership?.role !== 'hoa_admin') {
    throw new ForbiddenError();
  }
  const status = statusAt(pass, now);
  if (status !== 'active' && status !== 'waiting_approval') {
    throw new PassClosedError();
  }
  return { ...pass, status, wasApproved: pass.reviewedAt !== null };
}
