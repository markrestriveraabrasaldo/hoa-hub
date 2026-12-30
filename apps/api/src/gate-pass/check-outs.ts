import { eq } from 'drizzle-orm';
import type { Caller } from '../auth/caller.js';
import type { HoaData } from '../auth/hoa-scope.js';
import type { DutyGate } from './gate-duty.service.js';
import { gateEvents, type passes, visits } from './gate-pass.schema.js';
import { notifyMaker, type SavedNotifications } from './notifications.service.js';

/**
 * Saves that the visitor left by a gate. The visit is over at the first one,
 * and an outer gate after it is added to the same visit. The caller holds the
 * lock on the pass and has checked that this visit can be checked out here.
 */
export async function saveCheckOut(
  data: HoaData,
  {
    pass,
    visitId,
    gate,
    caller,
    requestKey,
    now,
  }: {
    readonly pass: Pick<typeof passes.$inferSelect, 'id' | 'type' | 'createdByAccountId'>;
    readonly visitId: number;
    readonly gate: DutyGate;
    readonly caller: Caller;
    readonly requestKey: string;
    readonly now: Date;
  },
): Promise<{ at: Date; alerts: SavedNotifications }> {
  await data.tx
    .update(visits)
    .set({ status: 'out', updatedAt: now })
    .where(data.owns(visits, eq(visits.id, visitId)));
  const [event] = await data.tx
    .insert(gateEvents)
    .values({
      hoaId: data.hoaId,
      passId: pass.id,
      visitId,
      gateId: gate.id,
      gateName: gate.name,
      guardAccountId: caller.accountId,
      kind: 'check_out',
      requestKey,
    })
    .returning({ id: gateEvents.id, at: gateEvents.createdAt });
  if (event === undefined) {
    throw new Error('The database did not return the new check-out.');
  }
  const alerts = await notifyMaker(
    data,
    pass.createdByAccountId,
    { kind: 'checked_out', gateEventId: event.id },
    { byEmail: pass.type !== 'staff' },
  );
  return { at: event.at, alerts };
}
