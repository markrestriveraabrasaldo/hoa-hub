import { asc, eq } from 'drizzle-orm';
import type { HoaData } from '../auth/hoa-scope.js';
import { clockIn, dayIn, weekdayOf } from '../payments/hoa-calendar.js';
import { checkGate } from './gate-coverage.js';
import type { DutyGate } from './gate-duty.service.js';
import { gateEvents, gates, type passes, visits } from './gate-pass.schema.js';
import { statusAt } from './pass-status.js';

export type ScanResult =
  | 'valid'
  | 'not_yet_valid'
  | 'expired'
  | 'cancelled'
  /** These three only for household staff. */
  | 'paused'
  | 'not_a_work_day'
  | 'outside_work_hours'
  | 'not_approved'
  | 'already_used'
  | 'checked_in_elsewhere'
  | 'wrong_gate'
  | 'not_found';

/** The pass that a guard holds, and the gate where they are. */
export interface Found {
  readonly data: HoaData;
  readonly pass: typeof passes.$inferSelect & { readonly timeZone: string };
  readonly gate: DutyGate;
}

/** A visitor who can be checked out at this gate, and where they came in. */
export interface Inside {
  readonly visitId: number;
  readonly gate: string;
  readonly at: Date;
}

export interface Answer {
  readonly result: ScanResult;
  readonly otherGates: readonly string[];
  /** Empty when there is nobody to check out here. */
  readonly inside: Inside | null;
}

const CLOSED = {
  cancelled: 'cancelled',
  ended: 'expired',
  waiting_approval: 'not_approved',
  rejected: 'not_approved',
  not_approved: 'not_approved',
} as const;

export function only(result: ScanResult): Answer {
  return { result, otherGates: [], inside: null };
}

/**
 * Whether the visitor may come in here, or the first thing that keeps them
 * out, and whether they can be checked out here. A pass that is over comes
 * first, because no other gate would help.
 */
export async function answerFor({ data, pass, gate }: Found, now: Date): Promise<Answer> {
  const place = await checkGate(data.tx, { gateId: gate.id, lotId: pass.lotId });
  const events = await eventsOf(data, pass.id);
  // One entry a day on a multi-day pass, and one ever on any other.
  const today = dayIn(pass.timeZone, now);
  const isCurrent = ({ day }: VisitEvent) => !pass.multiDay || day === today;
  // Whoever is in can leave, also when the pass was cancelled or waits again. At its end the visit is closed.
  const inside = place.valid && pass.endsAt > now ? insideOf(events, gate, isCurrent) : null;
  const status = statusAt(pass, now);
  if (status !== 'active') {
    return { ...only(CLOSED[status]), inside };
  }
  if (pass.pausedAt !== null) {
    return { ...only('paused'), inside };
  }
  if (!place.valid) {
    return { ...only('wrong_gate'), otherGates: place.rightGates.map(({ name }) => name) };
  }
  if (pass.startsAt > now) {
    return { ...only('not_yet_valid'), inside };
  }
  const checkIns = events.filter((event) => event.kind === 'check_in' && isCurrent(event));
  const sameKind = checkIns.filter(({ gateKind }) => gateKind === gate.kind);
  if (
    checkIns.some(({ status: visit }) => visit !== 'in') ||
    sameKind.some(({ gateId }) => gateId === gate.id) ||
    // Whoever came into the village is past the outer gate, so there they are on the way out.
    (sameKind.length === 0 && checkIns.some((event) => hasPassed(event, gate)))
  ) {
    return { ...only('already_used'), inside };
  }
  const [elsewhere] = sameKind;
  return elsewhere === undefined
    ? { ...only(workAnswer(pass, now)), inside }
    : { result: 'checked_in_elsewhere', otherGates: [elsewhere.gate], inside };
}

/** Household staff come in on their days, between their hours. Any other pass has none. */
function workAnswer(
  { workDays, workFrom, workTo, timeZone }: Found['pass'],
  now: Date,
): 'valid' | 'not_a_work_day' | 'outside_work_hours' {
  if (workDays === null || workFrom === null || workTo === null) {
    return 'valid';
  }
  if (!workDays.includes(weekdayOf(dayIn(timeZone, now)))) {
    return 'not_a_work_day';
  }
  const time = clockIn(timeZone, now);
  return time >= workFrom && time < workTo ? 'valid' : 'outside_work_hours';
}

type VisitEvent = Awaited<ReturnType<typeof eventsOf>>[number];

/** Whether someone who came in there is past this gate too. The outer gate and the one of the village are two steps of one visit. */
function hasPassed({ gateKind }: VisitEvent, gate: DutyGate): boolean {
  return gateKind === gate.kind || gate.kind === 'outer';
}

/** The newest visit that can be checked out here: the visitor came past this gate, and did not leave by one like it. */
function insideOf(
  events: readonly VisitEvent[],
  gate: DutyGate,
  isCurrent: (event: VisitEvent) => boolean,
): Inside | null {
  const cameIn = events.findLast(
    (event) =>
      event.kind === 'check_in' &&
      hasPassed(event, gate) &&
      // After the village they can still have the outer gate ahead of them, but not since another day.
      (event.status === 'in' || (event.status === 'out' && isCurrent(event))) &&
      !events.some(
        ({ kind, visitId, gateKind }) =>
          kind === 'check_out' && visitId === event.visitId && gateKind === gate.kind,
      ),
  );
  return cameIn === undefined
    ? null
    : { visitId: cameIn.visitId, gate: cameIn.gate, at: cameIn.at };
}

/** Every time the visitor passed a gate on this pass, oldest first. */
function eventsOf(data: HoaData, passId: number) {
  return data.tx
    .select({
      visitId: visits.id,
      day: visits.day,
      status: visits.status,
      kind: gateEvents.kind,
      gateId: gateEvents.gateId,
      gate: gateEvents.gateName,
      gateKind: gates.kind,
      at: gateEvents.createdAt,
    })
    .from(visits)
    .innerJoin(gateEvents, eq(gateEvents.visitId, visits.id))
    .innerJoin(gates, eq(gates.id, gateEvents.gateId))
    .where(data.owns(visits, eq(visits.passId, passId)))
    .orderBy(asc(gateEvents.createdAt), asc(gateEvents.id));
}
