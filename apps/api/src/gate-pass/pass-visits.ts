import { asc, eq, inArray } from 'drizzle-orm';
import type { HoaData } from '../auth/hoa-scope.js';
import { type GateEventKind, gateEvents, type VisitStatus, visits } from './gate-pass.schema.js';

/** One time the visitor came in on a pass, and what happened at which gate. */
export interface PassVisit {
  readonly status: VisitStatus;
  /** In the order they happened. An estate has an outer gate before the one of the village. */
  readonly events: readonly {
    readonly kind: GateEventKind;
    readonly gate: string;
    readonly at: Date;
  }[];
}

/** The visits of passes that the caller may see, oldest first. Who the guard was is left out. */
export async function visitsOf(
  data: HoaData,
  passIds: readonly number[],
): Promise<(passId: number) => readonly PassVisit[]> {
  const rows = await data.tx
    .select({
      passId: visits.passId,
      visitId: visits.id,
      status: visits.status,
      kind: gateEvents.kind,
      gate: gateEvents.gateName,
      at: gateEvents.createdAt,
    })
    .from(visits)
    .innerJoin(gateEvents, eq(gateEvents.visitId, visits.id))
    .where(data.owns(visits, inArray(visits.passId, [...passIds])))
    .orderBy(asc(visits.day), asc(gateEvents.createdAt), asc(gateEvents.id));
  // By pass and then by visit. A Map keeps the order of the rows.
  const byPass = new Map<number, Map<number, PassVisit>>();
  for (const { passId, visitId, status, ...event } of rows) {
    const onPass = byPass.get(passId) ?? new Map<number, PassVisit>();
    const events = [...(onPass.get(visitId)?.events ?? []), event];
    byPass.set(passId, onPass.set(visitId, { status, events }));
  }
  return (passId) => [...(byPass.get(passId)?.values() ?? [])];
}
