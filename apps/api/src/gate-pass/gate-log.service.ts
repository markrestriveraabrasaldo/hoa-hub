import { Injectable } from '@nestjs/common';
import { eq, inArray, sql } from 'drizzle-orm';
import type { Named } from '../auth/areas.service.js';
import type { Page, PageInput } from '../auth/auth-input.js';
import { hoas } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import { type HoaData, HoaScope, type Transaction } from '../auth/hoa-scope.js';
import { NotFoundError } from '../errors/app-errors.js';
import { billingBasics, USUAL_TIME_ZONE } from '../payments/dues-settings.service.js';
import { type Day, dayIn } from '../payments/hoa-calendar.js';
import { GateDutyService } from './gate-duty.service.js';
import { countEvents, type LogEntry, readLog, type Seen } from './gate-log.js';
import { recordGateLogViewed } from './gate-pass-audit.js';
import { gateEvents, gates, logbookEntries } from './gate-pass.schema.js';

export interface GateLog extends Page<LogEntry> {
  /** The day it is about, on a calendar where the gates are. */
  readonly day: Day;
  readonly timeZone: string;
}

export interface GuardLog extends GateLog {
  readonly gate: string;
  /** How often a visitor was checked in and out at this gate today. */
  readonly checkedIn: number;
  readonly checkedOut: number;
}

type LogQuery = PageInput & {
  readonly day?: Day | undefined;
  readonly gateId?: number | undefined;
};

/** The gate log by role (add-gate-pass, Decision 10). What each role sees is decided here, and nowhere else. */
@Injectable()
export class GateLogService {
  constructor(
    private readonly scope: HoaScope,
    private readonly duty: GateDutyService,
  ) {}

  forAdmin(caller: Caller, query: LogQuery, now = new Date()): Promise<GateLog> {
    return this.asAdmin(caller, async (seen, gatesSeen) => {
      const { gateId } = query;
      if (gateId !== undefined && !(await gatesSeen()).some(({ id }) => id === gateId)) {
        throw new NotFoundError();
      }
      return logOf(seen, query, now);
    });
  }

  gatesFor(caller: Caller): Promise<readonly Named[]> {
    return this.asAdmin(caller, (_seen, gatesSeen) => gatesSeen());
  }

  /** Today at the gate where the guard is on duty on this phone. */
  async forGuard(
    caller: Caller,
    sessionId: number,
    page: PageInput,
    now = new Date(),
  ): Promise<GuardLog> {
    const gate = await this.duty.gateOf(caller, sessionId);
    const work = async (tx: Transaction, timeZone: string): Promise<GuardLog> => {
      const seen: Seen = {
        tx,
        timeZone,
        events: eq(gateEvents.gateId, gate.id),
        logbook: eq(logbookEntries.gateId, gate.id),
        // Also of a visit that began yesterday, a guard sees only what happened today.
        onlyDay: true,
        hasOuterGates: gate.kind === 'outer',
      };
      const log = await logOf(seen, page, now);
      return { ...log, gate: gate.name, ...(await countEvents(seen, log.day)) };
    };
    return gate.estateId === null
      ? this.scope.runFor(caller, async (data) =>
          work(data.tx, (await billingBasics(data)).timeZone),
        )
      : this.scope.runAcrossHoas((tx) => work(tx, USUAL_TIME_ZONE));
  }

  /** What the HOA's own admins see, for a Product Owner. Every look is in the HOA's audit trail. */
  forSupport(caller: Caller, hoaId: number, query: LogQuery, now = new Date()): Promise<GateLog> {
    return this.scope.run(hoaId, async (data) => {
      if ((await data.tx.$count(hoas, eq(hoas.id, hoaId))) === 0) {
        throw new NotFoundError();
      }
      const log = await logOf(await seenByHoa(data), query, now);
      await recordGateLogViewed(data, caller, { day: log.day, page: query.page });
      return log;
    });
  }

  private asAdmin<T>(
    caller: Caller,
    work: (seen: Seen, gatesSeen: () => Promise<readonly Named[]>) => Promise<T>,
  ): Promise<T> {
    const { estateMembership } = caller;
    if (estateMembership === undefined) {
      return this.scope.runFor(caller, async (data) =>
        work(await seenByHoa(data), () => gatesOfHoa(data)),
      );
    }
    const { estateId } = estateMembership;
    // The visits are to lots of many HOAs. The gates keep it to what is the estate's.
    return this.scope.runAcrossHoas((tx) => {
      const ownGates = tx.select({ id: gates.id }).from(gates).where(eq(gates.estateId, estateId));
      return work(
        {
          tx,
          timeZone: USUAL_TIME_ZONE,
          events: inArray(gateEvents.gateId, ownGates),
          logbook: inArray(logbookEntries.gateId, ownGates),
          onlyDay: false,
          hasOuterGates: true,
        },
        () =>
          tx
            .select({ id: gates.id, name: gates.name })
            .from(gates)
            .where(eq(gates.estateId, estateId))
            .orderBy(sql`${gates.name} COLLATE natural_order`, gates.id),
      );
    });
  }
}

/** Every visit to a lot of the HOA, at every gate it went through. */
async function seenByHoa(data: HoaData): Promise<Seen> {
  return {
    tx: data.tx,
    timeZone: (await billingBasics(data)).timeZone,
    events: data.owns(gateEvents),
    logbook: data.owns(logbookEntries),
    onlyDay: false,
    // For the HOA, whoever left the village has left.
    hasOuterGates: false,
  };
}

/** The HOA's own gates, and those of its estate that a visitor to its lots went through. */
async function gatesOfHoa(data: HoaData): Promise<readonly Named[]> {
  const { tx } = data;
  const own = await tx
    .select({ id: gates.id, name: gates.name })
    .from(gates)
    .where(data.owns(gates));
  // An HOA can't read a gate of the estate, but it has the name in what happened there.
  const passed = [
    ...(await tx
      .selectDistinctOn([gateEvents.gateId], { id: gateEvents.gateId, name: gateEvents.gateName })
      .from(gateEvents)
      .where(data.owns(gateEvents))
      .orderBy(gateEvents.gateId, sql`${gateEvents.createdAt} DESC`)),
    ...(await tx
      .selectDistinctOn([logbookEntries.gateId], {
        id: logbookEntries.gateId,
        name: logbookEntries.gateName,
      })
      .from(logbookEntries)
      .where(data.owns(logbookEntries))
      .orderBy(logbookEntries.gateId, sql`${logbookEntries.createdAt} DESC`)),
  ];
  // The first of each id stays: the name it has now, or else had last.
  const byId = new Map([...own, ...passed].toReversed().map((gate) => [gate.id, gate]));
  return [...byId.values()].toSorted((one, other) =>
    one.name.localeCompare(other.name, 'en', { numeric: true }),
  );
}

async function logOf(seen: Seen, { day: asked, ...query }: LogQuery, now: Date): Promise<GateLog> {
  const { timeZone } = seen;
  const day = asked ?? dayIn(timeZone, now);
  return { ...(await readLog(seen, { ...query, day }, now)), day, timeZone };
}
