import { z } from 'zod';
import { apiDelete, apiGet, apiPatch, apiPost, apiPut, readJson } from '../../lib/api-client.ts';
import { type Change, draftLot, draftPlace, draftPlan, draftRoad } from './draft.ts';

const editing = z.object({
  editor: z.object({ name: z.string(), isYou: z.boolean() }),
  revision: z.string(),
});

const openedEditor = editing.extend({
  hoaName: z.string(),
  yourAccountId: z.number(),
  publishedAt: z.coerce.date().nullable(),
  shapes: z.object({
    lots: z.array(draftLot),
    places: z.array(draftPlace),
    roads: z.array(draftRoad),
    plan: draftPlan.nullable(),
  }),
  lots: z.array(z.object({ id: z.number(), name: z.string() })),
});
export type OpenedEditor = z.infer<typeof openedEditor>;

/** One request to save some changes. Sent again as it is until the backend has answered. */
export interface Save {
  readonly saveId: string;
  /** The revision these changes were made on. */
  readonly basedOn: string;
  readonly changes: readonly Change[];
}

const path = (hoaId: number) => `hoas/${String(hoaId)}/map-editor`;

// One request at a time, in the order they were made. Otherwise someone who
// leaves the editor and comes right back could lose the lock again to their
// own late goodbye.
let last: Promise<unknown> = Promise.resolve();
function inOrder<T>(work: () => Promise<T>): Promise<T> {
  // The next one goes ahead whether this one works or not.
  const next = last.then(work, work);
  last = next;
  return next;
}

/** Opens the draft. The person becomes its editor, unless someone else is editing. */
export function openEditor(hoaId: number): Promise<OpenedEditor> {
  return inOrder(async () => openedEditor.parse(await readJson(await apiPost(path(hoaId)))));
}

export function keepEditing(hoaId: number) {
  return inOrder(async () => editing.parse(await readJson(await apiPut(path(hoaId), {}))));
}

export function stopEditing(hoaId: number): Promise<void> {
  return inOrder(async () => {
    await apiDelete(path(hoaId));
  });
}

export function saveDraft(hoaId: number, { saveId, basedOn, changes }: Save): Promise<void> {
  return inOrder(async () => {
    const plan = changes.find((change) => change.kind === 'plan');
    await apiPatch(path(hoaId), {
      saveId,
      basedOn,
      lots: changes.flatMap((change) => {
        if (change.kind !== 'lot') {
          return [];
        }
        // The backend knows the name of a lot itself.
        const { lotName: _lotName, ...lot } = change.item;
        return [lot];
      }),
      places: changes.flatMap((change) => (change.kind === 'place' ? [change.item] : [])),
      roads: changes.flatMap((change) => (change.kind === 'road' ? [change.item] : [])),
      // Left out, the plan stays as it is.
      ...(plan === undefined ? {} : { plan: plan.item.plan }),
      removed: changes.flatMap((change) => (change.kind === 'removed' ? [change.item.key] : [])),
    });
  });
}

const storedPicture = z.object({ fileKey: z.string(), width: z.number(), height: z.number() });
export type StoredPicture = z.infer<typeof storedPicture>;

export type PictureKind = 'plan' | 'photo';

/** Sends a picture to be kept. It is on the draft once a save points at it. */
export async function addPicture(
  hoaId: number,
  kind: PictureKind,
  file: File,
): Promise<StoredPicture> {
  const form = new FormData();
  form.set(kind, file);
  return storedPicture.parse(await readJson(await apiPost(`${path(hoaId)}/${kind}s`, form)));
}

const link = z.object({ url: z.string() });

/** An address that shows the picture, for a minute. */
export async function pictureLink(
  hoaId: number,
  fileKey: string,
  signal: AbortSignal,
): Promise<string> {
  return (await apiGet(`${path(hoaId)}/files/${fileKey}`, link, signal)).url;
}
