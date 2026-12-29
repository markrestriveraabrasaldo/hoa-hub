import { and, eq } from 'drizzle-orm';
import type { Caller } from '../auth/caller.js';
import type { HoaData } from '../auth/hoa-scope.js';
import { NotFoundError } from '../errors/app-errors.js';
import type { DutyGate } from './gate-duty.service.js';
import {
  type GateEventKind,
  gateEvents,
  idChecks,
  type IdType,
  visits,
} from './gate-pass.schema.js';

interface Request {
  readonly passId: number;
  readonly caller: Caller;
  readonly requestKey: string;
}

/** When this same event was saved, if the phone sends it again because the answer got lost. */
export async function savedEvent(
  data: HoaData,
  kind: GateEventKind,
  { passId, caller, requestKey }: Request,
): Promise<Date | undefined> {
  // By the guard and the key alone, like the table keeps it unique. An estate's guard can be at another HOA's pass.
  const [saved] = await data.tx
    .select({ at: gateEvents.createdAt, kind: gateEvents.kind, passId: gateEvents.passId })
    .from(gateEvents)
    .where(
      and(eq(gateEvents.guardAccountId, caller.accountId), eq(gateEvents.requestKey, requestKey)),
    );
  if (saved !== undefined && (saved.passId !== passId || saved.kind !== kind)) {
    // The key belongs to something else, so this is not that request again.
    throw new NotFoundError();
  }
  return saved?.at;
}

/**
 * Saves that the visitor came in at a gate, with the type of every ID. The
 * caller holds the lock on the pass and has checked that it is valid here. All
 * of it is in the caller's transaction, so nothing is ever half saved.
 */
export async function saveCheckIn(
  data: HoaData,
  {
    passId,
    multiDay,
    today,
    gate,
    caller,
    idTypes,
    requestKey,
  }: Request & {
    readonly multiDay: boolean;
    readonly today: string;
    readonly gate: DutyGate;
    readonly idTypes: readonly IdType[];
  },
): Promise<Date> {
  const { tx, hoaId } = data;
  // A pass of one entry has one visit, also when midnight passes between the outer gate and the village.
  const [open] = await tx
    .select({ id: visits.id })
    .from(visits)
    .where(
      data.owns(visits, eq(visits.passId, passId), multiDay ? eq(visits.day, today) : undefined),
    );
  const [visit] =
    open === undefined
      ? await tx
          .insert(visits)
          .values({ hoaId, passId, day: today, status: 'in' })
          .returning({ id: visits.id })
      : [open];
  const [event] = await tx
    .insert(gateEvents)
    .values({
      hoaId,
      passId,
      visitId: visit?.id ?? 0,
      gateId: gate.id,
      gateName: gate.name,
      guardAccountId: caller.accountId,
      kind: 'check_in',
      requestKey,
    })
    .returning({ id: gateEvents.id, at: gateEvents.createdAt });
  if (event === undefined) {
    throw new Error('The database did not return the new check-in.');
  }
  await tx
    .insert(idChecks)
    .values(idTypes.map((idType) => ({ hoaId, gateEventId: event.id, idType })));
  return event.at;
}
