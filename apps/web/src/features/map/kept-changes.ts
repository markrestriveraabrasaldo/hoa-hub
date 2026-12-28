import { z } from 'zod';
import { type Change, changeSchema } from './draft.ts';

/**
 * Changes to a map draft that the backend does not have yet, kept in this
 * browser so a lost connection or a closed tab loses nothing (add-map, design
 * Decision 11). The one thing the app stores on a device (WEB-12). It holds
 * shapes, lot names and places, and nothing about people.
 */

const KEEP_MS = 7 * 24 * 60 * 60 * 1000;

const keptSchema = z.object({ keptAt: z.number(), changes: z.array(changeSchema) });

/** Whose changes, and to which map. Someone else on the same device is never offered them. */
export interface KeptFor {
  readonly hoaId: number;
  readonly accountId: number;
}

const nameOf = ({ hoaId, accountId }: KeptFor) =>
  `hoa-hub:map-changes:${String(hoaId)}:${String(accountId)}`;

export function keepChanges(whose: KeptFor, changes: readonly Change[]): void {
  try {
    if (changes.length === 0) {
      localStorage.removeItem(nameOf(whose));
    } else {
      localStorage.setItem(nameOf(whose), JSON.stringify({ keptAt: Date.now(), changes }));
    }
  } catch {
    // The browser gives no storage, such as in a private window. The changes
    // are still in the open page, and it keeps trying to save them.
  }
}

/** What was kept in the last 7 days. */
export function keptChanges(whose: KeptFor): readonly Change[] {
  try {
    const kept = keptSchema.safeParse(JSON.parse(localStorage.getItem(nameOf(whose)) ?? 'null'));
    if (kept.success && Date.now() - kept.data.keptAt <= KEEP_MS) {
      return kept.data.changes;
    }
    localStorage.removeItem(nameOf(whose));
  } catch {
    // Not readable, so there is nothing to offer.
  }
  return [];
}
