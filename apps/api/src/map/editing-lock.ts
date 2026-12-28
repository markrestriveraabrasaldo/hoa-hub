import { and, eq } from 'drizzle-orm';
import { accounts } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import type { HoaData } from '../auth/hoa-scope.js';
import { MAP_AUDIT_ACTIONS, recordMapEvent } from './map-audit.js';
import { NotEditingError } from './map-errors.js';
import { mapEditLocks } from './map.schema.js';

/**
 * One editor at a time (design Decision 10). Every function here locks the
 * HOA's row until the transaction ends, so two people who open the editor at
 * the same moment, or a save and a takeover, happen one after the other.
 */

const IDLE_MS = 15 * 60 * 1000;

export interface Editor {
  readonly name: string;
  readonly isYou: boolean;
}

/**
 * Makes the caller the editor when nobody is, or when whoever was has been
 * idle for 15 minutes. Gives back who the editor is now.
 */
export async function takeLock(data: HoaData, caller: Caller): Promise<Editor> {
  const { tx, hoaId } = data;
  const now = new Date();
  const mine = { accountId: caller.accountId, lastActiveAt: now };
  const [taken] = await tx
    .insert(mapEditLocks)
    .values({ hoaId, ...mine })
    .onConflictDoNothing({ target: mapEditLocks.hoaId })
    .returning({ id: mapEditLocks.id });
  const held = taken === undefined ? await holderOf(data) : undefined;
  if (held === undefined) {
    return { name: await nameOf(data, caller.accountId), isYou: true };
  }

  const isYou = held.accountId === caller.accountId;
  const isIdle = now.getTime() - held.lastActiveAt.getTime() > IDLE_MS;
  if (!isYou && !isIdle) {
    return { name: held.name, isYou };
  }
  await tx
    .update(mapEditLocks)
    // Someone who comes back after a long break starts anew.
    .set({ ...mine, hasEdits: held.hasEdits && !isIdle })
    .where(data.owns(mapEditLocks));
  if (!isYou) {
    await recordMapEvent(data, caller, MAP_AUDIT_ACTIONS.editingTakenOver, {
      aboutAccountId: held.accountId,
    });
  }
  return { name: await nameOf(data, caller.accountId), isYou: true };
}

/** For work that does not change the draft yet. Refuses anyone who is not the editor, and notes that the editor is active. */
export async function requireLock(
  data: HoaData,
  caller: Caller,
): Promise<{ readonly hasEdits: boolean }> {
  const held = await holderOf(data);
  if (held?.accountId !== caller.accountId) {
    throw new NotEditingError(held?.name);
  }
  await data.tx
    .update(mapEditLocks)
    .set({ lastActiveAt: new Date() })
    .where(data.owns(mapEditLocks));
  return held;
}

/** `requireLock` for a save. */
export async function holdLock(data: HoaData, caller: Caller): Promise<void> {
  const held = await requireLock(data, caller);
  await data.tx.update(mapEditLocks).set({ hasEdits: true }).where(data.owns(mapEditLocks));
  if (caller.isProductOwner && !held.hasEdits) {
    await recordMapEvent(data, caller, MAP_AUDIT_ACTIONS.editedBySupport);
  }
}

/** When the editor is closed. Does nothing when someone else is the editor. */
export async function releaseLock({ tx, hoaId }: HoaData, caller: Caller): Promise<void> {
  await tx
    .delete(mapEditLocks)
    .where(and(eq(mapEditLocks.hoaId, hoaId), eq(mapEditLocks.accountId, caller.accountId)));
}

async function holderOf(data: HoaData) {
  const [held] = await data.tx
    .select({
      accountId: mapEditLocks.accountId,
      lastActiveAt: mapEditLocks.lastActiveAt,
      hasEdits: mapEditLocks.hasEdits,
      name: accounts.name,
    })
    .from(mapEditLocks)
    .innerJoin(accounts, eq(accounts.id, mapEditLocks.accountId))
    .where(data.owns(mapEditLocks))
    .for('update', { of: mapEditLocks });
  return held;
}

async function nameOf({ tx }: HoaData, accountId: number): Promise<string> {
  const [account] = await tx
    .select({ name: accounts.name })
    .from(accounts)
    .where(eq(accounts.id, accountId));
  return account?.name ?? '';
}
