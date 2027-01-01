import { Injectable } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import type { Page, PageInput } from '../auth/auth-input.js';
import { hoas, lots } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import { featureIsOn } from '../auth/hoa-features.js';
import {
  EstateData,
  HoaData,
  HoaScope,
  type OwnerData,
  type Transaction,
} from '../auth/hoa-scope.js';
import { nameContains } from '../auth/lots.service.js';
import { InvalidInputError } from '../errors/app-errors.js';
import { AppLogger } from '../logging/app-logger.js';
import { billingBasics } from '../payments/dues-settings.service.js';
import { type Day, dayIn, daysBefore } from '../payments/hoa-calendar.js';
import { gateCoversLot } from './gate-coverage.js';
import { recordLogbookVisit } from './gate-pass-audit.js';
import { gates, logbookEntries } from './gate-pass.schema.js';
import { instantOf } from './pass-times.js';

/** A lot to pick from. An estate has lots of many HOAs, so the HOA is there too. */
export interface LogbookLot {
  readonly id: number;
  readonly name: string;
  readonly hoaName: string;
}

export interface LogbookInput {
  readonly gateId: number;
  readonly lotId: number;
  readonly visitorName: string;
  /** As a clock where the HOA is showed it. */
  readonly cameInAt: string;
  readonly leftAt: string | null;
  readonly requestKey: string;
}

export interface LogbookVisit {
  readonly visitorName: string;
  readonly gate: string;
  readonly lotName: string;
  readonly hoaName: string;
  readonly cameInAt: Date;
  readonly leftAt: Date | null;
  readonly timeZone: string;
}

/** How many days after the visit it can still be entered. */
const DAYS_LATE = 7;

/** Visits from the paper logbook (gate-check spec, "Logbook entries"). */
@Injectable()
export class LogbookService {
  constructor(
    private readonly scope: HoaScope,
    private readonly logger: AppLogger,
  ) {}

  lots(
    caller: Caller,
    { gateId, search, page, pageSize }: PageInput & { gateId: number; search: string },
  ): Promise<Page<LogbookLot>> {
    return this.atOwnGates(caller, async (data) => {
      // Refuses another HOA's or estate's gate, and one of an HOA for an Estate Admin.
      await data.get(gates, gateId);
      const matching = and(allowedLots(data, gateId), nameContains(search));
      const items = await data.tx
        .select({ id: lots.id, name: lots.name, hoaName: hoas.name })
        .from(lots)
        .innerJoin(hoas, eq(hoas.id, lots.hoaId))
        .where(matching)
        .orderBy(
          sql`${hoas.name} COLLATE natural_order`,
          sql`${lots.name} COLLATE natural_order`,
          lots.id,
        )
        .limit(pageSize)
        .offset((page - 1) * pageSize);
      return { items, total: await data.tx.$count(lots, matching) };
    });
  }

  async add(caller: Caller, input: LogbookInput, now = new Date()): Promise<LogbookVisit> {
    const { gateId, lotId, visitorName, requestKey } = input;
    const { id, visit } = await this.atOwnGates(caller, async (data) => {
      const gate = await data.find(gates, gateId);
      if (gate === undefined) {
        throw wrong('gateId', 'Pick a gate from the list.');
      }
      const [lot] = await data.tx
        .select({ name: lots.name, hoaId: lots.hoaId, hoaName: hoas.name })
        .from(lots)
        .innerJoin(hoas, eq(hoas.id, lots.hoaId))
        .where(and(allowedLots(data, gateId), eq(lots.id, lotId)));
      if (lot === undefined) {
        throw wrong('lotId', 'Pick the lot from the list.');
      }
      const { hoaId, hoaName } = lot;
      const hoa = new HoaData(data.tx, hoaId);
      const { timeZone } = await billingBasics(hoa);
      const cameInAt = await instantOf(hoa, input.cameInAt);
      const leftAt = input.leftAt === null ? null : await instantOf(hoa, input.leftAt);
      const day = dayIn(timeZone, cameInAt);
      checkTimes({ cameInAt, leftAt, day }, daysBefore(dayIn(timeZone, now), DAYS_LATE), now);

      const [added] = await data.tx
        .insert(logbookEntries)
        .values({
          hoaId,
          lotId,
          gateId,
          gateName: gate.name,
          visitorName,
          cameInAt,
          leftAt,
          enteredByAccountId: caller.accountId,
          requestKey,
        })
        // The same request again, because its answer got lost.
        .onConflictDoNothing({
          target: [logbookEntries.enteredByAccountId, logbookEntries.requestKey],
        })
        .returning({ id: logbookEntries.id });
      if (added !== undefined) {
        await recordLogbookVisit(data, caller, gateId, {
          entryId: added.id,
          gate: gate.name,
          lot: data.owner.hoaId === null ? `${hoaName}, ${lot.name}` : lot.name,
          day,
        });
      }
      return {
        id: added?.id,
        visit: {
          visitorName,
          gate: gate.name,
          lotName: lot.name,
          hoaName,
          cameInAt,
          leftAt,
          timeZone,
        },
      };
    });
    if (id !== undefined) {
      this.logger.event('logbook_visit_added', { entryId: id, gateId });
    }
    return visit;
  }

  /** An estate's gate is for lots of many HOAs, which only a transaction across HOAs can see. */
  private atOwnGates<T>(caller: Caller, work: (data: OwnerData) => Promise<T>): Promise<T> {
    const { estateMembership } = caller;
    return estateMembership === undefined
      ? this.scope.runFor(caller, work)
      : this.scope.runAcrossHoas((tx: Transaction) =>
          work(new EstateData(tx, estateMembership.estateId)),
        );
  }
}

/** An HOA Admin enters visits to any lot of their HOA, and an Estate Admin only to those their gate is for. */
function allowedLots(data: OwnerData, gateId: number) {
  return data.owner.hoaId === null
    ? and(gateCoversLot(data.tx, gateId), featureIsOn(lots.hoaId, 'gate_passes'))
    : eq(lots.hoaId, data.owner.hoaId);
}

function checkTimes(
  { cameInAt, leftAt, day }: { cameInAt: Date; leftAt: Date | null; day: Day },
  oldestDay: Day,
  now: Date,
): void {
  if (cameInAt > now) {
    throw wrong('cameInAt', 'Enter a time that has passed.');
  }
  if (day < oldestDay) {
    throw wrong('cameInAt', `Visits can be added up to ${String(DAYS_LATE)} days later.`);
  }
  if (leftAt !== null && leftAt <= cameInAt) {
    throw wrong('leftAt', 'Enter a time after they came in.');
  }
  if (leftAt !== null && leftAt > now) {
    throw wrong('leftAt', 'Enter a time that has passed.');
  }
}

function wrong(field: string, message: string): InvalidInputError {
  return new InvalidInputError([{ field, message }]);
}
