import { Injectable } from '@nestjs/common';
import { asc, eq, gt } from 'drizzle-orm';
import type { Named } from '../auth/areas.service.js';
import type { Page, PageInput } from '../auth/auth-input.js';
import { accounts, lots } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import { type HoaData, HoaScope } from '../auth/hoa-scope.js';
import { NotFoundError } from '../errors/app-errors.js';
import { billingBasics } from '../payments/dues-settings.service.js';
import { submittedBy } from '../payments/payments.service.js';
import { PASS_AUDIT_ACTIONS, recordPassEvent } from './gate-pass-audit.js';
import { PassNotWaitingError } from './gate-pass-errors.js';
import { passes } from './gate-pass.schema.js';
import { NotificationsService, notifyMaker } from './notifications.service.js';
import { approvableUntil, statusAt } from './pass-status.js';
import { passColumns, type PassView } from './passes.service.js';

export interface WaitingPass extends PassView {
  readonly lot: Named;
  /** Empty when the person's details were erased. */
  readonly createdBy: string | null;
}

export interface WaitingPasses extends Page<WaitingPass> {
  /** The passes' times are shown in the time zone of the HOA. */
  readonly timeZone: string;
}

/** An admin decides about the passes that need approval (passes spec, "Approval for construction passes"). */
@Injectable()
export class PassApprovalsService {
  constructor(
    private readonly scope: HoaScope,
    private readonly notifications: NotificationsService,
  ) {}

  /** The passes that wait, the one that starts first at the top. */
  waiting(caller: Caller, { page, pageSize }: PageInput, now = new Date()): Promise<WaitingPasses> {
    return this.scope.runFor(caller, async (data) => {
      const waits = waitingPasses(data, now);
      const items = await data.tx
        .select({
          ...passColumns,
          lot: { id: lots.id, name: lots.name },
          createdBy: submittedBy,
        })
        .from(passes)
        .innerJoin(lots, eq(lots.id, passes.lotId))
        .innerJoin(accounts, eq(accounts.id, passes.createdByAccountId))
        .where(waits)
        .orderBy(asc(passes.startsAt), asc(passes.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize);
      return {
        items,
        total: await data.tx.$count(passes, waits),
        timeZone: (await billingBasics(data)).timeZone,
      };
    });
  }

  approve(caller: Caller, passId: number, now = new Date()): Promise<void> {
    return this.decide(caller, passId, null, now);
  }

  reject(caller: Caller, passId: number, reason: string, now = new Date()): Promise<void> {
    return this.decide(caller, passId, reason, now);
  }

  private async decide(
    caller: Caller,
    passId: number,
    rejectionReason: string | null,
    now: Date,
  ): Promise<void> {
    const alerts = await this.scope.runFor(caller, async (data) => {
      const { lotId, type, createdByAccountId } = await lockWaiting(data, passId, now);
      await data.tx
        .update(passes)
        .set({
          status: rejectionReason === null ? 'active' : 'rejected',
          rejectionReason,
          reviewedByAccountId: caller.accountId,
          reviewedAt: now,
          updatedAt: now,
        })
        .where(data.owns(passes, eq(passes.id, passId)));
      await recordPassEvent(
        data,
        caller,
        rejectionReason === null ? PASS_AUDIT_ACTIONS.approved : PASS_AUDIT_ACTIONS.rejected,
        { passId, type },
        lotId,
      );
      // An admin who made the pass knows what they decided.
      return createdByAccountId === caller.accountId
        ? undefined
        : notifyMaker(data, createdByAccountId, {
            kind: rejectionReason === null ? 'pass_approved' : 'pass_rejected',
            passId,
          });
    });
    if (alerts !== undefined) {
      this.notifications.sendSoon(alerts);
    }
  }
}

/** One that has started was not approved in time, so it does not wait any more. */
export function waitingPasses(data: HoaData, now: Date) {
  return data.owns(passes, eq(passes.status, 'waiting_approval'), gt(approvableUntil, now));
}

/** The pass, locked, if it still waits. Of two admins who decide at once, only the first does. */
async function lockWaiting(data: HoaData, passId: number, now: Date) {
  const [pass] = await data.tx
    .select({
      lotId: passes.lotId,
      type: passes.type,
      createdByAccountId: passes.createdByAccountId,
      status: passes.status,
      startsAt: passes.startsAt,
      endsAt: passes.endsAt,
    })
    .from(passes)
    .where(data.owns(passes, eq(passes.id, passId)))
    .for('update');
  if (pass === undefined) {
    throw new NotFoundError();
  }
  if (statusAt(pass, now) !== 'waiting_approval') {
    throw new PassNotWaitingError();
  }
  return pass;
}
