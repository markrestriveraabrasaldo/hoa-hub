import { Injectable } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { hoas, lots } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import { type HoaData, HoaScope } from '../auth/hoa-scope.js';
import type { LotView } from '../auth/lots.service.js';
import { NotFoundError } from '../errors/app-errors.js';
import { applySave, type DraftShapes, findDraft, readShapes, startDraft } from './draft.js';
import { type Editor, releaseLock, takeLock, holdLock } from './editing-lock.js';
import { DraftChangedError } from './map-errors.js';
import type { SaveInput } from './map-input.js';
import { mapVersions } from './map.schema.js';

/** Who is editing the draft, and which save it is at. */
export interface EditingView {
  readonly editor: Editor;
  readonly revision: string;
}

/** Everything the editor opens with. */
export interface MapEditorView extends EditingView {
  readonly hoaName: string;
  /** When the map that members see was published. Empty when none is. */
  readonly publishedAt: Date | null;
  readonly shapes: DraftShapes;
  /** The whole lot list, to link shapes to and to say which lots are not on the map. */
  readonly lots: readonly LotView[];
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
    return this.inHoa(caller, hoaId, async (data) => {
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
        editor,
        revision,
        publishedAt: published?.at ?? null,
        shapes: await readShapes(data, id),
        lots: await data.tx
          .select({ id: lots.id, name: lots.name })
          .from(lots)
          .where(data.owns(lots))
          .orderBy(sql`${lots.name} COLLATE natural_order`, lots.id),
      };
    });
  }

  /** Says the editor is still at work. Takes the lock again if it ran out and nobody else has it. */
  keepEditing(caller: Caller, hoaId: number): Promise<EditingView> {
    return this.inHoa(caller, hoaId, async (data) => {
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
    return this.inHoa(caller, hoaId, (data) => releaseLock(data, caller));
  }

  /** Saves what changed. Sending the same save again gives the same answer. */
  save(caller: Caller, hoaId: number, save: SaveInput): Promise<{ revision: string }> {
    return this.inHoa(caller, hoaId, async (data) => {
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

  /**
   * The HOA in the address, when the caller may edit its map. To an admin,
   * another HOA's map does not exist. The role was checked by the guard.
   */
  private inHoa<T>(caller: Caller, hoaId: number, work: (data: HoaData) => Promise<T>): Promise<T> {
    if (!caller.isProductOwner && caller.membership?.hoaId !== hoaId) {
      return Promise.reject(new NotFoundError());
    }
    return this.scope.run(hoaId, work);
  }
}
