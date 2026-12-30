import { z } from 'zod';
import { apiDelete, apiGet, apiPatch, apiPost, apiPut, readJson } from '../../lib/api-client.ts';
import { listPath, pageOf } from '../../lib/paging.ts';
import { type Change, draftLot, draftPlace, draftPlan, draftRoad, type Lot } from './draft.ts';

const editing = z.object({
  editor: z.object({ name: z.string(), isYou: z.boolean() }),
  revision: z.string(),
});

const lotList = z.array(z.object({ id: z.number(), name: z.string() }));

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
  lots: lotList,
  /** The villages and phases a new lot can be in. */
  lotAreas: lotList,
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

/** The lots with these names. Those that are not on the lot list yet are added to it. */
export async function lotsOfBlock(
  hoaId: number,
  names: readonly string[],
  areaId: number | null,
): Promise<Lot[]> {
  const answer = await apiPost(`${path(hoaId)}/lots`, {
    names,
    ...(areaId === null ? {} : { areaId }),
  });
  return lotList.parse(await readJson(answer));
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

const mapProblem = z.discriminatedUnion('kind', [
  z.object({
    kind: z.enum(['lot_crosses_itself', 'lot_not_linked', 'place_name', 'place_note']),
    key: z.string(),
  }),
  z.object({ kind: z.literal('lots_overlap'), key: z.string(), otherKey: z.string() }),
]);
export type MapProblem = z.infer<typeof mapProblem>;

const mapCheck = z.object({ problems: z.array(mapProblem), farAway: z.array(z.string()) });
export type MapCheck = z.infer<typeof mapCheck>;

/** What keeps the saved draft from being published. */
export function checkDraft(hoaId: number, signal: AbortSignal): Promise<MapCheck> {
  return apiGet(`${path(hoaId)}/problems`, mapCheck, signal);
}

const publishResult = z.union([
  z.object({ published: z.number() }),
  mapCheck.extend({ published: z.null() }),
]);
export type PublishResult = z.infer<typeof publishResult>;

/** Publishes the draft as it was at this revision, unless something on it is in the way. */
export function publishDraft(
  hoaId: number,
  basedOn: string,
  isFarConfirmed: boolean,
): Promise<PublishResult> {
  return inOrder(async () =>
    publishResult.parse(
      await readJson(await apiPost(`${path(hoaId)}/publish`, { basedOn, isFarConfirmed })),
    ),
  );
}

const mapVersion = z.object({
  number: z.number(),
  publishedAt: z.coerce.date(),
  publishedBy: z.string().nullable(),
  editedBySupport: z.boolean(),
  isCurrent: z.boolean(),
});
export type MapVersion = z.infer<typeof mapVersion>;

export function fetchVersions(hoaId: number, page: number, signal: AbortSignal) {
  return apiGet(listPath(`${path(hoaId)}/versions`, page), pageOf(mapVersion), signal);
}

/** Publishes an earlier version again. Gives back its new number. */
export function restoreVersion(hoaId: number, number: number, basedOn: string): Promise<number> {
  return inOrder(async () => {
    const answer = await apiPost(`${path(hoaId)}/versions/${String(number)}/restore`, { basedOn });
    return z.object({ published: z.number() }).parse(await readJson(answer)).published;
  });
}
