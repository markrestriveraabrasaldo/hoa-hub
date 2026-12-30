import { Injectable } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { type Named, placesForLots } from '../auth/areas.service.js';
import { hoas, lots } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import { HoaScope } from '../auth/hoa-scope.js';
import { type LotView, lotsNamed } from '../auth/lots.service.js';
import { NotFoundError } from '../errors/app-errors.js';
import { applySave, type DraftShapes, findDraft, readShapes, startDraft } from './draft.js';
import { type Editor, releaseLock, takeLock, holdLock } from './editing-lock.js';
import { runForEditor } from './editor-access.js';
import { MAP_AUDIT_ACTIONS, recordMapEvent } from './map-audit.js';
import { DraftChangedError } from './map-errors.js';
import type { BlockLotsInput, SaveInput } from './map-input.js';
import { mapVersions } from './map.schema.js';

/** Who is editing the draft, and which save it is at. */
export interface EditingView {
  readonly editor: Editor;
  readonly revision: string;
}

/** Everything the editor opens with. */
export interface MapEditorView extends EditingView {
  readonly hoaName: string;
  /** Keeps one person's unsaved changes apart from another's on a shared device. */
  readonly yourAccountId: number;
  /** When the map that members see was published. Empty when none is. */
  readonly publishedAt: Date | null;
  readonly shapes: DraftShapes;
  /** The whole lot list, to link shapes to and to say which lots are not on the map. */
  readonly lots: readonly LotView[];
  /** Where a new lot can be. There is something to pick only when there are more than one. */
  readonly lotAreas: readonly Named[];
}

/**
 * Editing an HOA's map as a draft that members do not see (editing spec). For
 * the HOA's own admins, and for Product Owners in any HOA.
 */
@Injectable()
export class MapEditorService {
  constructor(private readonly scope: HoaScope) {}

  /** Opens the draft, and makes the caller its editor unless someone else is editing. */
  open(caller: Caller, hoaId: number): Promise<MapEditorView> {
    return runForEditor(this.scope, caller, hoaId, async (data) => {
      const [hoa] = await data.tx.select({ name: hoas.name }).from(hoas).where(eq(hoas.id, hoaId));
      if (hoa === undefined) {
        throw new NotFoundError();
      }
      const editor = await takeLock(data, caller);
      const { id, revision } = (await findDraft(data)) ?? (await startDraft(data));
      const [published] = await data.tx
        .select({ at: mapVersions.publishedAt })
        .from(mapVersions)
        .where(data.owns(mapVersions, eq(mapVersions.status, 'published')));
      return {
        hoaName: hoa.name,
        yourAccountId: caller.accountId,
        editor,
        revision,
        publishedAt: published?.at ?? null,
        shapes: await readShapes(data, id),
        lots: await data.tx
          .select({ id: lots.id, name: lots.name })
          .from(lots)
          .where(data.owns(lots))
          .orderBy(sql`${lots.name} COLLATE natural_order`, lots.id),
        lotAreas: await placesForLots(data),
      };
    });
  }

  /** Says the editor is still at work. Takes the lock again if it ran out and nobody else has it. */
  keepEditing(caller: Caller, hoaId: number): Promise<EditingView> {
    return runForEditor(this.scope, caller, hoaId, async (data) => {
      const editor = await takeLock(data, caller);
      const draft = await findDraft(data);
      if (draft === undefined) {
        // Nobody opened the editor yet, or the draft was published.
        throw new DraftChangedError();
      }
      return { editor, revision: draft.revision };
    });
  }

  stopEditing(caller: Caller, hoaId: number): Promise<void> {
    return runForEditor(this.scope, caller, hoaId, (data) => releaseLock(data, caller));
  }

  /** The lots with these names, to link a split block to. New ones go on the lot list for good. */
  lotsOfBlock(caller: Caller, hoaId: number, block: BlockLotsInput): Promise<LotView[]> {
    return runForEditor(this.scope, caller, hoaId, async (data) => {
      await holdLock(data, caller);
      const { found, added } = await lotsNamed(data, block);
      const [first, last] = [added[0], added.at(-1)];
      if (first !== undefined && last !== undefined) {
        await recordMapEvent(data, caller, MAP_AUDIT_ACTIONS.lotsAdded, {
          details: { count: added.length, first: first.name, last: last.name },
        });
      }
      return [...found];
    });
  }

  /** Saves what changed. Sending the same save again gives the same answer. */
  save(caller: Caller, hoaId: number, save: SaveInput): Promise<{ revision: string }> {
    return runForEditor(this.scope, caller, hoaId, async (data) => {
      await holdLock(data, caller);
      const draft = await findDraft(data);
      if (draft?.revision === save.saveId) {
        return { revision: save.saveId };
      }
      if (draft?.revision !== save.basedOn) {
        throw new DraftChangedError();
      }
      await applySave(data, draft.id, save);
      await data.tx
        .update(mapVersions)
        .set({
          revision: save.saveId,
          updatedAt: new Date(),
          ...(caller.isProductOwner ? { editedBySupport: true } : {}),
        })
        .where(data.owns(mapVersions, eq(mapVersions.id, draft.id)));
      return { revision: save.saveId };
    });
  }
}
