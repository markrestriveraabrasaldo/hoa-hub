import { Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gt, not, or, type SQL, sql } from 'drizzle-orm';
import type { Named } from '../auth/areas.service.js';
import type { Page, PageInput } from '../auth/auth-input.js';
import { hoas, lots } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import { type HoaData, HoaScope } from '../auth/hoa-scope.js';
import { sinceTheyJoined } from '../auth/since-joined.js';
import { InvalidInputError, NotFoundError } from '../errors/app-errors.js';
import { AppLogger } from '../logging/app-logger.js';
import { billingBasics } from '../payments/dues-settings.service.js';
import { type PassStatus, type PassType, passes } from './gate-pass.schema.js';
import { PassCodes } from './pass-codes.js';
import { typesToApprove } from './pass-settings.service.js';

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

export interface PassDetails extends PassView {
  readonly hoaName: string;
  readonly lotName: string;
  readonly timeZone: string;
  readonly createdAt: Date;
  /** Why an admin said no. */
  readonly rejectionReason: string | null;
  /** Only for the person who made the pass, and only while it can still be used. */
  readonly backupCode: string | null;
}

export interface PassList extends Page<PassView>, PassForm {}

export type PassGroup = 'active' | 'history';

const HOUR = 60 * 60 * 1000;
const LONGEST = { oneVisit: 24 * HOUR, multiDay: 7 * 24 * HOUR };
/** Times are picked to the minute, so the minute that runs now has not passed yet. */
const MINUTE = 60 * 1000;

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

  form(caller: Caller): Promise<PassForm> {
    return this.scope.runFor(caller, (data) => formOf(data, caller));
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
      const waits = (await typesToApprove(data)).includes(input.type);
      const times = checkedTimes(await instantsOf(data, input), input.multiDay, waits, now);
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
  list(
    caller: Caller,
    group: PassGroup,
    { page, pageSize }: PageInput,
    now = new Date(),
  ): Promise<PassList> {
    return this.scope.runFor(caller, async (data) => {
      const usable = isUsable(now);
      const shown = ofOwnLot(data, caller, group === 'active' ? usable : not(usable));
      const found = await data.tx
        .select(passColumns)
        .from(passes)
        .where(shown)
        .orderBy(
          ...(group === 'active'
            ? [asc(passes.startsAt), asc(passes.id)]
            : [desc(passes.startsAt), desc(passes.id)]),
        )
        .limit(pageSize)
        .offset((page - 1) * pageSize);
      return {
        ...(await formOf(data, caller)),
        items: found.map((pass) => ({ ...pass, status: statusAt(pass, now) })),
        total: await data.tx.$count(passes, shown),
      };
    });
  }

  one(caller: Caller, passId: number, now = new Date()): Promise<PassDetails> {
    return this.scope.runFor(caller, async (data) => {
      const [found] = await data.tx
        .select({
          ...passColumns,
          rejectionReason: passes.rejectionReason,
          createdAt: passes.createdAt,
          createdBy: passes.createdByAccountId,
          codeSeed: passes.codeSeed,
          hoaName: hoas.name,
          lotName: lots.name,
        })
        .from(passes)
        .innerJoin(hoas, eq(hoas.id, passes.hoaId))
        .innerJoin(lots, eq(lots.id, passes.lotId))
        .where(ofOwnLot(data, caller, eq(passes.id, passId)));
      if (found === undefined) {
        throw new NotFoundError();
      }
      const { createdBy, codeSeed, ...pass } = found;
      const status = statusAt(pass, now);
      const isOpen = status === 'active' || status === 'waiting_approval';
      return {
        ...pass,
        status,
        timeZone: (await billingBasics(data)).timeZone,
        backupCode:
          isOpen && createdBy === caller.accountId
            ? this.codes.codesFor(codeSeed).backupCode
            : null,
      };
    });
  }
}

/** What a pass is at this moment. Its times count at once, whatever is stored. */
export function statusAt(
  { status, startsAt, endsAt }: Pick<PassView, 'status' | 'startsAt' | 'endsAt'>,
  now: Date,
): PassStatus {
  if (status === 'waiting_approval' && startsAt <= now) {
    return 'not_approved';
  }
  return status === 'active' && endsAt <= now ? 'ended' : status;
}

/** `statusAt` in a query: passes that are active or still wait for approval. */
function isUsable(now: Date): SQL {
  const usable = or(
    and(eq(passes.status, 'active'), gt(passes.endsAt, now)),
    and(eq(passes.status, 'waiting_approval'), gt(passes.startsAt, now)),
  );
  return usable ?? sql`false`;
}

/** Passes for the caller's lot, made since they live there. The visitors of the people before them are not theirs to see. */
function ofOwnLot(data: HoaData, caller: Caller, only: SQL): SQL {
  return data.owns(
    passes,
    eq(passes.lotId, caller.membership?.lotId ?? 0),
    sinceTheyJoined(data, caller, passes.createdAt),
    only,
  );
}

async function formOf(data: HoaData, { membership }: Caller): Promise<PassForm> {
  const { id, name } = await data.get(lots, membership?.lotId ?? 0);
  return {
    lot: { id, name },
    timeZone: (await billingBasics(data)).timeZone,
    needsApproval: await typesToApprove(data),
  };
}

interface Times {
  readonly startsAt: Date;
  readonly endsAt: Date;
}

/** The moments that the clock where the HOA is shows these times. */
async function instantsOf(data: HoaData, { startsAt, endsAt }: PassInput): Promise<Times> {
  const { timeZone } = await billingBasics(data);
  const [found] = await data.tx
    .select({
      startsAt: sql<Date>`${startsAt}::timestamp AT TIME ZONE ${timeZone}`.mapWith(passes.startsAt),
      endsAt: sql<Date>`${endsAt}::timestamp AT TIME ZONE ${timeZone}`.mapWith(passes.endsAt),
    })
    .from(hoas)
    .where(eq(hoas.id, data.hoaId));
  if (found === undefined) {
    throw new NotFoundError();
  }
  return found;
}

function checkedTimes(times: Times, multiDay: boolean, waits: boolean, now: Date): Times {
  const { startsAt, endsAt } = times;
  if (now.getTime() - startsAt.getTime() >= MINUTE) {
    throw wrong('startsAt', 'Pick a start that has not passed yet.');
  }
  if (waits && startsAt <= now) {
    throw wrong('startsAt', 'Pick a later start, so your admin can approve the pass first.');
  }
  if (endsAt <= startsAt) {
    throw wrong('endsAt', 'Pick an end after the start.');
  }
  if (endsAt.getTime() - startsAt.getTime() > (multiDay ? LONGEST.multiDay : LONGEST.oneVisit)) {
    throw wrong(
      'endsAt',
      multiDay
        ? 'A multi-day pass lasts at most 7 days.'
        : 'A pass for one visit lasts at most 24 hours. Pick an earlier end, or a multi-day pass.',
    );
  }
  return times;
}

function wrong(field: string, message: string): InvalidInputError {
  return new InvalidInputError([{ field, message }]);
}
