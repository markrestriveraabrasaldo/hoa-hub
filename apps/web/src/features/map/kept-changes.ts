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

const nameOf = (hoaId: number) => `hoa-hub:map-changes:${String(hoaId)}`;

export function keepChanges(hoaId: number, changes: readonly Change[]): void {
  try {
    if (changes.length === 0) {
      localStorage.removeItem(nameOf(hoaId));
    } else {
      localStorage.setItem(nameOf(hoaId), JSON.stringify({ keptAt: Date.now(), changes }));
    }
  } catch {
    // The browser gives no storage, such as in a private window. The changes
    // are still in the open page, and it keeps trying to save them.
  }
}

/** What was kept in the last 7 days. */
export function keptChanges(hoaId: number): readonly Change[] {
  try {
    const kept = keptSchema.safeParse(JSON.parse(localStorage.getItem(nameOf(hoaId)) ?? 'null'));
    if (kept.success && Date.now() - kept.data.keptAt <= KEEP_MS) {
      return kept.data.changes;
    }
    localStorage.removeItem(nameOf(hoaId));
  } catch {
    // Not readable, so there is nothing to offer.
  }
  return [];
}
