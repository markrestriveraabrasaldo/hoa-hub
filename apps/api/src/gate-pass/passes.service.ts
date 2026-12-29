import { Injectable } from '@nestjs/common';
import { and, asc, desc, eq, exists, not, type SQL, sql } from 'drizzle-orm';
import type { Named } from '../auth/areas.service.js';
import type { Page, PageInput } from '../auth/auth-input.js';
import { accounts, hoas, lots } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import { type HoaData, HoaScope } from '../auth/hoa-scope.js';
import { sinceTheyJoined } from '../auth/since-joined.js';
import { NotFoundError } from '../errors/app-errors.js';
import { AppLogger } from '../logging/app-logger.js';
import { billingBasics } from '../payments/dues-settings.service.js';
import { submittedBy } from '../payments/payments.service.js';
import { type PassStatus, type PassType, passes, visits } from './gate-pass.schema.js';
import { isUsable, statusAt } from './pass-status.js';
import { PassCodes } from './pass-codes.js';
import { activeLimitOf, activePassesOf, holdPlace, keepToLimit } from './pass-limits.service.js';
import { typesToApprove } from './pass-settings.service.js';
import { checkedTimes, instantOf } from './pass-times.js';
import { type PassVisit, visitsOf } from './pass-visits.js';

export interface PassInput {
  readonly visitorName: string;
  readonly type: PassType;
  readonly note: string | null;
  readonly people: number;
  readonly plateNumber: string | null;
  readonly multiDay: boolean;
  /** The time on a clock where the HOA is, such as `2026-12-29T14:00`. */
  readonly startsAt: string;
  readonly endsAt: string;
}

/** What a member needs before they fill in a pass. */
export interface PassForm {
  readonly lot: Named;
  /** Times are given and shown in the time zone of the HOA. */
  readonly timeZone: string;
  /** The types that wait for an admin. */
  readonly needsApproval: readonly PassType[];
}

export interface PassView {
  readonly id: number;
  readonly visitorName: string;
  readonly type: PassType;
  readonly note: string | null;
  readonly people: number;
  readonly plateNumber: string | null;
  readonly multiDay: boolean;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly status: PassStatus;
}

/** With the visits on it, oldest first. */
export interface VisitedPass extends PassView {
  readonly visits: readonly PassVisit[];
}

export interface PassDetails extends VisitedPass {
  readonly lotId: number;
  readonly hoaName: string;
  readonly lotName: string;
  readonly timeZone: string;
  readonly createdAt: Date;
  /** Why an admin said no. */
  readonly rejectionReason: string | null;
  /** Who made it, for an admin. Its name is empty when the person's details were erased. */
  readonly createdBy: { readonly name: string | null } | null;
  /** An admin approved it for the times it has. Other times need approval again, unless an admin picks them. */
  readonly isApproved: boolean;
  /** What the caller can still change about it. `all` is also cancelling it, and `people` only a higher number. */
  readonly changes: 'all' | 'people' | 'none';
  /** Both only for the person who made the pass, and only while it can still be used. */
  readonly backupCode: string | null;
  /** What the visitor's link ends in, and so what the QR code holds. */
  readonly linkToken: string | null;
}

/** A member's passes. The limit is on those they made themselves, and the list also has those of the others in their lot. */
export interface PassList extends Page<VisitedPass>, PassForm {
  readonly activeCount: number;
  readonly activeLimit: number;
}

export interface LotPass extends VisitedPass {
  /** Empty when the person's details were erased. */
  readonly createdBy: string | null;
}

/** The passes of one lot, for an admin. */
export interface LotPassList extends Page<LotPass>, PassForm {
  readonly activeLimit: number;
}

export type PassGroup = 'active' | 'history';

export const passColumns = {
  id: passes.id,
  visitorName: passes.visitorName,
  type: passes.type,
  note: passes.note,
  people: passes.people,
  plateNumber: passes.plateNumber,
  multiDay: passes.multiDay,
  startsAt: passes.startsAt,
  endsAt: passes.endsAt,
  status: passes.status,
};

/** Visitors' passes, for the lot they are going to (passes spec, "Create a pass" and "Pass history for members"). */
@Injectable()
export class PassesService {
  constructor(
    private readonly scope: HoaScope,
    private readonly codes: PassCodes,
    private readonly logger: AppLogger,
  ) {}

  form(caller: Caller, lotId = caller.membership?.lotId ?? 0): Promise<PassForm> {
    return this.scope.runFor(caller, (data) => formOf(data, lotId));
  }

  /** A member makes a pass for their own lot, and an HOA Admin for any lot of their HOA. */
  async create(
    caller: Caller,
    lotId: number,
    input: PassInput,
    now = new Date(),
  ): Promise<{ readonly id: number }> {
    const { membership } = caller;
    const created = await this.scope.runFor(caller, async (data) => {
      if (membership?.role !== 'hoa_admin' && membership?.lotId !== lotId) {
        throw new NotFoundError();
      }
      await data.get(lots, lotId);
      await holdPlace(data, caller);
      if (membership.role === 'hoa_member') {
        await keepToLimit(data, caller, lotId, now);
      }
      const waits = (await typesToApprove(data)).includes(input.type);
      const times = checkedTimes(
        {
          startsAt: await instantOf(data, input.startsAt),
          endsAt: await instantOf(data, input.endsAt),
        },
        { multiDay: input.multiDay, waits },
        now,
      );
      const seed = this.codes.newSeed();
      const { linkToken, backupCode } = this.codes.codesFor(seed);
      const [pass] = await data.tx
        .insert(passes)
        .values({
          hoaId: data.hoaId,
          lotId,
          createdByAccountId: caller.accountId,
          visitorName: input.visitorName,
          type: input.type,
          note: input.note,
          people: input.people,
          plateNumber: input.plateNumber,
          multiDay: input.multiDay,
          ...times,
          status: waits ? 'waiting_approval' : 'active',
          codeSeed: seed,
          linkTokenHash: this.codes.hash(linkToken),
          backupCodeHash: this.codes.hash(backupCode),
        })
        .returning({ id: passes.id });
      if (pass === undefined) {
        throw new Error('The database did not return the new pass.');
      }
      return { id: pass.id, hoaId: data.hoaId };
    });
    // Ids only: nothing about the visitor goes into a log.
    this.logger.event('pass_created', {
      passId: created.id,
      hoaId: created.hoaId,
      accountId: caller.accountId,
    });
    return { id: created.id };
  }

  /** The passes of the caller's lot: those that can still be used, soonest first, or the rest, latest first. */
  list(caller: Caller, group: PassGroup, page: PageInput, now = new Date()): Promise<PassList> {
    const lotId = caller.membership?.lotId ?? 0;
    return this.scope.runFor(caller, async (data) => {
      const { items, total } = await listed(data, seenBy(data, caller), group, page, now);
      return {
        ...(await formOf(data, lotId)),
        items: items.map(({ createdBy: _createdBy, ...pass }) => pass),
        total,
        activeCount: await activePassesOf(data, caller, lotId, now),
        activeLimit: await activeLimitOf(data, lotId),
      };
    });
  }

  /** The same for any lot of the HOA of an admin. */
  ofLot(
    caller: Caller,
    lotId: number,
    group: PassGroup,
    page: PageInput,
    now = new Date(),
  ): Promise<LotPassList> {
    return this.scope.runFor(caller, async (data) => ({
      ...(await formOf(data, lotId)),
      ...(await listed(data, data.owns(passes, eq(passes.lotId, lotId)), group, page, now)),
      activeLimit: await activeLimitOf(data, lotId),
    }));
  }

  one(caller: Caller, passId: number, now = new Date()): Promise<PassDetails> {
    return this.scope.runFor(caller, async (data) => {
      const [found] = await data.tx
        .select({
          ...passColumns,
          rejectionReason: passes.rejectionReason,
          createdAt: passes.createdAt,
          lotId: passes.lotId,
          reviewedAt: passes.reviewedAt,
          creatorId: passes.createdByAccountId,
          creatorName: submittedBy,
          hasCheckedIn: hasCheckedIn(data),
          codeSeed: passes.codeSeed,
          hoaName: hoas.name,
          lotName: lots.name,
        })
        .from(passes)
        .innerJoin(hoas, eq(hoas.id, passes.hoaId))
        .innerJoin(lots, eq(lots.id, passes.lotId))
        .innerJoin(accounts, eq(accounts.id, passes.createdByAccountId))
        .where(and(seenBy(data, caller), eq(passes.id, passId)));
      if (found === undefined) {
        throw new NotFoundError();
      }
      const { creatorId, creatorName, codeSeed, reviewedAt, hasCheckedIn: isIn, ...pass } = found;
      const isAdmin = caller.membership?.role === 'hoa_admin';
      const isMine = creatorId === caller.accountId;
      const status = statusAt(pass, now);
      const isOpen = status === 'active' || status === 'waiting_approval';
      return {
        ...pass,
        status,
        visits: (await visitsOf(data, [passId]))(passId),
        timeZone: (await billingBasics(data)).timeZone,
        isApproved: status === 'active' && reviewedAt !== null,
        createdBy: isAdmin ? { name: creatorName } : null,
        changes: isOpen && (isMine || isAdmin) ? (isIn ? 'people' : 'all') : 'none',
        ...(isOpen && isMine
          ? this.codes.codesFor(codeSeed)
          : { backupCode: null, linkToken: null }),
      };
    });
  }
}

/**
 * The passes the caller may see. An admin sees those of the HOA. A member sees
 * those for their lot, made since they live there: the visitors of the people
 * before them are not theirs to see.
 */
export function seenBy(data: HoaData, caller: Caller): SQL {
  return caller.membership?.role === 'hoa_admin'
    ? data.owns(passes)
    : data.owns(
        passes,
        eq(passes.lotId, caller.membership?.lotId ?? 0),
        sinceTheyJoined(data, caller, passes.createdAt),
      );
}

/** Whether the visitor came in on the pass, at any gate and on any day. */
export function hasCheckedIn(data: HoaData): SQL<boolean> {
  return sql<boolean>`${exists(
    data.tx
      .select({ id: visits.id })
      .from(visits)
      .where(data.owns(visits, eq(visits.passId, passes.id))),
  )}`;
}

async function listed(
  data: HoaData,
  among: SQL,
  group: PassGroup,
  { page, pageSize }: PageInput,
  now: Date,
): Promise<Page<LotPass>> {
  const usable = isUsable(now);
  const shown = and(among, group === 'active' ? usable : not(usable));
  const found = await data.tx
    .select({ ...passColumns, createdBy: submittedBy })
    .from(passes)
    .innerJoin(accounts, eq(accounts.id, passes.createdByAccountId))
    .where(shown)
    .orderBy(
      ...(group === 'active'
        ? [asc(passes.startsAt), asc(passes.id)]
        : [desc(passes.startsAt), desc(passes.id)]),
    )
    .limit(pageSize)
    .offset((page - 1) * pageSize);
  const visitsOn = await visitsOf(
    data,
    found.map(({ id }) => id),
  );
  return {
    items: found.map((pass) => ({
      ...pass,
      status: statusAt(pass, now),
      visits: visitsOn(pass.id),
    })),
    total: await data.tx.$count(passes, shown),
  };
}

async function formOf(data: HoaData, lotId: number): Promise<PassForm> {
  const { id, name } = await data.get(lots, lotId);
  return {
    lot: { id, name },
    timeZone: (await billingBasics(data)).timeZone,
    needsApproval: await typesToApprove(data),
  };
}
