import { and, asc, desc, eq, exists, inArray, isNotNull, type SQL, sql } from 'drizzle-orm';
import { alias, type AnyPgColumn, unionAll } from 'drizzle-orm/pg-core';
import type { Page, PageInput } from '../auth/auth-input.js';
import { accounts, hoas, lots } from '../auth/auth.schema.js';
import type { Transaction } from '../auth/hoa-scope.js';
import { nameUnlessErased } from '../auth/erased.js';
import type { Day } from '../payments/hoa-calendar.js';
import {
  gateEvents,
  gates,
  logbookEntries,
  passes,
  type PassType,
  type RefusalReason,
  visits,
} from './gate-pass.schema.js';

/** The part of the log that someone sees. */
export interface Seen {
  readonly tx: Transaction;
  /** Where the gates are, for what a day is. */
  readonly timeZone: string;
  /** Which rows of `gate_events` and of `logbook_entries`. Nothing else is ever read of a visit. */
  readonly events: SQL;
  readonly logbook: SQL;
  /** Of each visit only what happened on the day of the log, and not the whole of it. */
  readonly onlyDay: boolean;
  /** They look after an outer gate: whoever left the village has not left there yet. */
  readonly hasOuterGates: boolean;
}

/** One line of the log: a visit, a visitor who was sent away, or a visit from the paper logbook. */
export interface LogEntry {
  readonly kind: 'visit' | 'refused' | 'logbook';
  readonly id: number;
  readonly visitorName: string;
  /** The paper logbook does not have these. */
  readonly type: PassType | null;
  readonly people: number | null;
  readonly plateNumber: string | null;
  readonly hoaName: string;
  readonly lotName: string;
  /** `no_check_out`: the pass ended and nobody checked them out. For a visit only. */
  readonly status: 'in' | 'out' | 'no_check_out' | null;
  /** In the order they happened. */
  readonly events: readonly LogEvent[];
  /** Why they were sent away. The note says what `other` was. */
  readonly reason: RefusalReason | null;
  readonly note: string | null;
}

export interface LogEvent {
  readonly kind: 'check_in' | 'check_out' | 'refused';
  readonly gate: string;
  readonly at: Date;
  /** Empty when the guard's details were erased, and for the paper logbook. */
  readonly guard: string | null;
}

const isRefusal = sql`CASE WHEN ${gateEvents.visitId} IS NULL THEN ${gateEvents.id} END`;

/** Whoever came in on a day, or was sent away or left then. The last one who came is first. */
export async function readLog(
  seen: Seen,
  {
    day,
    gateId,
    page,
    pageSize,
  }: PageInput & { readonly day: Day; readonly gateId?: number | undefined },
  now: Date,
): Promise<Page<LogEntry>> {
  const { tx } = seen;
  const listed = unionAll(
    tx
      .select({
        visitId: sql<number | null>`${gateEvents.visitId}`.mapWith(Number).as('visit_id'),
        refusalId: sql<number | null>`${isRefusal}`.mapWith(Number).as('refusal_id'),
        logbookId: sql<number | null>`NULL::bigint`.mapWith(Number).as('logbook_id'),
        at: sql`min(${gateEvents.createdAt})`.as('at'),
      })
      .from(gateEvents)
      .where(
        and(
          seen.events,
          onDay(gateEvents.createdAt, day, seen),
          gateId === undefined ? undefined : eq(gateEvents.gateId, gateId),
        ),
      )
      .groupBy(gateEvents.visitId, isRefusal),
    tx
      .select({
        visitId: sql<number | null>`NULL::bigint`.mapWith(Number).as('visit_id'),
        refusalId: sql<number | null>`NULL::bigint`.mapWith(Number).as('refusal_id'),
        logbookId: sql<number | null>`${logbookEntries.id}`.mapWith(Number).as('logbook_id'),
        at: sql`${logbookEntries.cameInAt}`.as('at'),
      })
      .from(logbookEntries)
      .where(
        and(
          seen.logbook,
          onDay(logbookEntries.cameInAt, day, seen),
          gateId === undefined ? undefined : eq(logbookEntries.gateId, gateId),
        ),
      ),
  ).as('listed');
  const rows = await tx
    .select({
      visitId: listed.visitId,
      refusalId: listed.refusalId,
      logbookId: listed.logbookId,
    })
    .from(listed)
    .orderBy(desc(listed.at), desc(listed.visitId), desc(listed.refusalId), desc(listed.logbookId))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  const ids = (of: 'visitId' | 'refusalId' | 'logbookId') =>
    rows.map((row) => row[of]).filter((id) => id !== null);
  const visitEntries = await visitsOf(seen, ids('visitId'), day, now);
  const refusals = await refusalsOf(seen, ids('refusalId'));
  const fromLogbook = await logbookOf(seen, ids('logbookId'));
  return {
    items: rows
      .map(
        ({ visitId, refusalId, logbookId }) =>
          visitEntries.get(visitId ?? 0) ??
          refusals.get(refusalId ?? 0) ??
          fromLogbook.get(logbookId ?? 0),
      )
      .filter((entry) => entry !== undefined),
    total: await tx.$count(listed),
  };
}

/** How often a visitor was checked in and out on a day. */
export async function countEvents(
  seen: Seen,
  day: Day,
): Promise<{ checkedIn: number; checkedOut: number }> {
  const count = (kind: 'check_in' | 'check_out') =>
    seen.tx.$count(
      gateEvents,
      and(seen.events, onDay(gateEvents.createdAt, day, seen), eq(gateEvents.kind, kind)),
    );
  return { checkedIn: await count('check_in'), checkedOut: await count('check_out') };
}

/** From midnight to midnight, on a clock where the gates are. */
function onDay(at: AnyPgColumn, day: Day, { timeZone }: Seen): SQL {
  const midnight = (days: number) =>
    sql`(${day}::date + ${days}::int)::timestamp AT TIME ZONE ${timeZone}`;
  return sql`${at} >= ${midnight(0)} AND ${at} < ${midnight(1)}`;
}

const guard = nameUnlessErased(accounts, gateEvents.hoaId, gateEvents.createdAt);

const ofPass = {
  visitorName: passes.visitorName,
  type: passes.type,
  people: passes.people,
  plateNumber: passes.plateNumber,
  hoaName: hoas.name,
  lotName: lots.name,
};
const otherEvents = alias(gateEvents, 'other_events');

async function visitsOf(
  seen: Seen,
  ids: readonly number[],
  day: Day,
  now: Date,
): Promise<ReadonlyMap<number, LogEntry>> {
  const { tx } = seen;
  const leftByOuterGate = exists(
    tx
      .select({ id: otherEvents.id })
      .from(otherEvents)
      .innerJoin(gates, eq(gates.id, otherEvents.gateId))
      .where(
        and(
          eq(otherEvents.visitId, visits.id),
          eq(otherEvents.kind, 'check_out'),
          eq(gates.kind, 'outer'),
        ),
      ),
  );
  const found = await tx
    .select({
      id: visits.id,
      ...ofPass,
      status: visits.status,
      endsAt: passes.endsAt,
      leftByOuterGate: sql<boolean>`${leftByOuterGate}`,
    })
    .from(visits)
    .innerJoin(passes, eq(passes.id, visits.passId))
    .innerJoin(lots, eq(lots.id, passes.lotId))
    .innerJoin(hoas, eq(hoas.id, visits.hoaId))
    .where(
      and(
        inArray(visits.id, [...ids]),
        // Scoped by itself too, and not only by where the ids come from (DB-7).
        inArray(
          visits.id,
          tx.select({ id: gateEvents.visitId }).from(gateEvents).where(seen.events),
        ),
      ),
    );
  const events = await tx
    .select({
      visitId: gateEvents.visitId,
      kind: gateEvents.kind,
      gate: gateEvents.gateName,
      at: gateEvents.createdAt,
      guard,
      gateKind: gates.kind,
    })
    .from(gateEvents)
    .innerJoin(accounts, eq(accounts.id, gateEvents.guardAccountId))
    // Nothing for an HOA at a gate of the estate, which it can't read.
    .leftJoin(gates, eq(gates.id, gateEvents.gateId))
    .where(
      and(
        seen.events,
        inArray(gateEvents.visitId, [...ids]),
        seen.onlyDay ? onDay(gateEvents.createdAt, day, seen) : undefined,
      ),
    )
    .orderBy(asc(gateEvents.createdAt), asc(gateEvents.id));

  return new Map(
    found.map(({ status, endsAt, leftByOuterGate: hasLeftOuter, ...visit }) => {
      const own = events.filter(({ visitId }) => visitId === visit.id);
      const isAtOuterGate = seen.hasOuterGates && own.some(({ gateKind }) => gateKind === 'outer');
      const hasLeft = isAtOuterGate ? hasLeftOuter : status === 'out';
      const isOver = status === 'closed_no_checkout' || endsAt <= now;
      return [
        visit.id,
        {
          kind: 'visit',
          ...visit,
          status: hasLeft ? 'out' : isOver ? 'no_check_out' : 'in',
          events: own.map(({ kind, gate, at, guard: name }) => ({ kind, gate, at, guard: name })),
          reason: null,
          note: null,
        },
      ];
    }),
  );
}

async function refusalsOf(
  { tx, events }: Seen,
  ids: readonly number[],
): Promise<ReadonlyMap<number, LogEntry>> {
  const found = await tx
    .select({
      id: gateEvents.id,
      ...ofPass,
      reason: gateEvents.reason,
      note: gateEvents.note,
      gate: gateEvents.gateName,
      at: gateEvents.createdAt,
      guard,
    })
    .from(gateEvents)
    .innerJoin(passes, eq(passes.id, gateEvents.passId))
    .innerJoin(lots, eq(lots.id, passes.lotId))
    .innerJoin(hoas, eq(hoas.id, gateEvents.hoaId))
    .innerJoin(accounts, eq(accounts.id, gateEvents.guardAccountId))
    .where(and(events, inArray(gateEvents.id, [...ids]), isNotNull(gateEvents.reason)));
  return new Map(
    found.map(({ gate, at, guard: name, ...refusal }) => [
      refusal.id,
      {
        kind: 'refused',
        ...refusal,
        status: null,
        events: [{ kind: 'refused', gate, at, guard: name }],
      },
    ]),
  );
}

async function logbookOf(
  { tx, logbook }: Seen,
  ids: readonly number[],
): Promise<ReadonlyMap<number, LogEntry>> {
  const found = await tx
    .select({
      id: logbookEntries.id,
      visitorName: logbookEntries.visitorName,
      hoaName: hoas.name,
      lotName: lots.name,
      gate: logbookEntries.gateName,
      cameInAt: logbookEntries.cameInAt,
      leftAt: logbookEntries.leftAt,
    })
    .from(logbookEntries)
    .innerJoin(lots, eq(lots.id, logbookEntries.lotId))
    .innerJoin(hoas, eq(hoas.id, logbookEntries.hoaId))
    .where(and(logbook, inArray(logbookEntries.id, [...ids])));
  return new Map(
    found.map(({ gate, cameInAt, leftAt, ...entry }) => [
      entry.id,
      {
        kind: 'logbook',
        ...entry,
        type: null,
        people: null,
        plateNumber: null,
        status: null,
        events: [
          { kind: 'check_in', gate, at: cameInAt, guard: null },
          ...(leftAt === null
            ? []
            : [{ kind: 'check_out' as const, gate, at: leftAt, guard: null }]),
        ],
        reason: null,
        note: null,
      },
    ]),
  );
}
