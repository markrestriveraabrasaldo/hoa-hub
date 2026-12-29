import type { Caller } from '../auth/caller.js';
import type { HoaData, OwnerData } from '../auth/hoa-scope.js';
import { recordRefusal } from './gate-pass-audit.js';
import type { DutyGate } from './gate-duty.service.js';
import { gateEvents, type passes, type RefusalReason } from './gate-pass.schema.js';
import { notifyMaker, type SavedNotifications } from './notifications.service.js';

/** Why a visitor may not come in. Only `other` has a note, which says what it was. */
export type Refusal =
  | { readonly reason: Exclude<RefusalReason, 'other'> }
  | { readonly reason: 'other'; readonly note: string };

/**
 * Saves that a guard sent the visitor away, for whom an admin and the member
 * can see it (gate-check spec, "Refuse entry"). It is no visit and changes
 * nothing about the pass, so the guard can scan it again later.
 */
export async function saveRefusal(
  data: HoaData,
  {
    pass,
    gate,
    gateOwner,
    caller,
    refusal,
    requestKey,
  }: {
    readonly pass: Pick<typeof passes.$inferSelect, 'id' | 'type' | 'createdByAccountId'>;
    readonly gate: DutyGate;
    readonly gateOwner: OwnerData;
    readonly caller: Caller;
    readonly refusal: Refusal;
    readonly requestKey: string;
  },
): Promise<{ at: Date; alerts: SavedNotifications }> {
  const { reason } = refusal;
  const [event] = await data.tx
    .insert(gateEvents)
    .values({
      hoaId: data.hoaId,
      passId: pass.id,
      gateId: gate.id,
      gateName: gate.name,
      guardAccountId: caller.accountId,
      kind: 'refused',
      reason,
      note: refusal.reason === 'other' ? refusal.note : null,
      requestKey,
    })
    .returning({ id: gateEvents.id, at: gateEvents.createdAt });
  if (event === undefined) {
    throw new Error('The database did not return the new refusal.');
  }
  await recordRefusal(gateOwner, caller, gate.id, {
    passId: pass.id,
    type: pass.type,
    gate: gate.name,
    reason,
  });
  const alerts = await notifyMaker(data, pass.createdByAccountId, {
    kind: 'entry_refused',
    gateEventId: event.id,
  });
  return { at: event.at, alerts };
}
