import { eq } from 'drizzle-orm';
import type { Caller } from '../auth/caller.js';
import type { HoaData } from '../auth/hoa-scope.js';
import type { DutyGate } from './gate-duty.service.js';
import { gateEvents, idChecks, type IdType, visits } from './gate-pass.schema.js';

interface Request {
  readonly passId: number;
  readonly caller: Caller;
  readonly requestKey: string;
}

/** When this same check-in was saved, if the phone sends it again because the answer got lost. */
export async function savedCheckIn(
  data: HoaData,
  { passId, caller, requestKey }: Request,
): Promise<Date | undefined> {
  const [saved] = await data.tx
    .select({ at: gateEvents.createdAt })
    .from(gateEvents)
    .innerJoin(visits, eq(visits.id, gateEvents.visitId))
    .where(
      data.owns(
        gateEvents,
        eq(visits.passId, passId),
        eq(gateEvents.kind, 'check_in'),
        eq(gateEvents.guardAccountId, caller.accountId),
        eq(gateEvents.requestKey, requestKey),
      ),
    );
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
