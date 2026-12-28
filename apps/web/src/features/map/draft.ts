import { z } from 'zod';
import type { LineShape, MapLot, PointShape, PolygonShape, Position } from './map-style.ts';

const position = z.tuple([z.number(), z.number()]);
const point: z.ZodType<PointShape> = z.object({ type: z.literal('Point'), coordinates: position });
const polygon: z.ZodType<PolygonShape> = z.object({
  type: z.literal('Polygon'),
  coordinates: z.array(z.array(position)),
});
const line: z.ZodType<LineShape> = z.object({
  type: z.literal('LineString'),
  coordinates: z.array(position),
});

export const PLACE_TYPES = [
  'gate',
  'guardhouse',
  'clubhouse',
  'pool',
  'park',
  'court',
  'chapel',
  'playground',
  'parking',
  'other',
] as const;

/** A lot's shape or pin. A name without a `lotId` is the name of a lot that was removed. */
export const draftLot = z.object({
  key: z.uuid(),
  lotId: z.number().nullable(),
  lotName: z.string().nullable(),
  street: z.string().nullable(),
  shape: z.union([point, polygon]),
});
export type DraftLot = z.infer<typeof draftLot>;

export const draftPlace = z.object({
  key: z.uuid(),
  type: z.enum(PLACE_TYPES),
  name: z.string(),
  openingHours: z.string().nullable(),
  note: z.string().nullable(),
  isMainGate: z.boolean(),
  photoKey: z.uuid().nullable(),
  shape: point,
});
export type DraftPlace = z.infer<typeof draftPlace>;

export const draftRoad = z.object({ key: z.uuid(), shape: line });
export type DraftRoad = z.infer<typeof draftRoad>;

/** Top left, top right, bottom right and bottom left. */
export type Corners = [Position, Position, Position, Position];

/** The subdivision plan under the draft, to trace over. */
export const draftPlan = z.object({
  fileKey: z.uuid(),
  corners: z.object({
    type: z.literal('MultiPoint'),
    coordinates: z.tuple([position, position, position, position]),
  }),
  opacityPercent: z.number(),
});
export type DraftPlan = z.infer<typeof draftPlan>;

export interface Lot {
  readonly id: number;
  readonly name: string;
}

/** Everything on the draft. */
export interface Draft {
  readonly lots: readonly DraftLot[];
  readonly places: readonly DraftPlace[];
  readonly roads: readonly DraftRoad[];
  readonly plan: DraftPlan | null;
}

/** A map has one plan, so every change to it has the same key. */
export const PLAN_KEY = 'plan';

/** One thing that was added, changed or taken off. */
export const changeSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('lot'), item: draftLot }),
  z.object({ kind: z.literal('place'), item: draftPlace }),
  z.object({ kind: z.literal('road'), item: draftRoad }),
  z.object({
    kind: z.literal('plan'),
    item: z.object({ key: z.literal(PLAN_KEY), plan: draftPlan.nullable() }),
  }),
  z.object({ kind: z.literal('removed'), item: z.object({ key: z.uuid() }) }),
]);
export type Change = z.infer<typeof changeSchema>;

/** The draft after these changes. */
export function applyChanges(draft: Draft, changes: Iterable<Change>): Draft {
  let { lots, places, roads, plan } = draft;
  for (const change of changes) {
    switch (change.kind) {
      case 'lot':
        lots = put(lots, change.item);
        break;
      case 'place':
        places = put(places, change.item);
        break;
      case 'road':
        roads = put(roads, change.item);
        break;
      case 'plan':
        plan = change.item.plan;
        break;
      case 'removed':
      default: {
        const { key } = change.item;
        lots = without(lots, key);
        places = without(places, key);
        roads = without(roads, key);
      }
    }
  }
  return { lots, places, roads, plan };
}

function put<T extends { readonly key: string }>(items: readonly T[], item: T): readonly T[] {
  return items.some(({ key }) => key === item.key)
    ? items.map((old) => (old.key === item.key ? item : old))
    : [...items, item];
}

function without<T extends { readonly key: string }>(
  items: readonly T[],
  gone: string,
): readonly T[] {
  return items.some(({ key }) => key === gone) ? items.filter(({ key }) => key !== gone) : items;
}

/**
 * Changes that were kept on this device, made to fit the draft as it is now. A
 * lot that someone else drew or took off the list since then is let go, so
 * its shape comes back without a lot.
 */
export function fitChanges(
  changes: readonly Change[],
  draft: Draft,
  lotList: readonly Lot[],
): Change[] {
  const listed = new Set(lotList.map(({ id }) => id));
  const changed = new Set(changes.map(({ item }) => item.key));
  const taken = new Set(
    draft.lots.filter(({ key }) => !changed.has(key)).map(({ lotId }) => lotId),
  );
  return changes.map((change) => {
    if (change.kind !== 'lot' || change.item.lotId === null) {
      return change;
    }
    const { lotId } = change.item;
    if (listed.has(lotId) && !taken.has(lotId)) {
      taken.add(lotId);
      return change;
    }
    return { ...change, item: { ...change.item, lotId: null, lotName: null } };
  });
}

/** The lots that have no shape or pin yet, in the order of the lot list. */
export function lotsNotOnMap(draft: Draft, lotList: readonly Lot[]): readonly Lot[] {
  const drawn = new Set(draft.lots.map(({ lotId }) => lotId));
  return lotList.filter(({ id }) => !drawn.has(id));
}

/** The draft as the map draws it. */
export function toMapLots(
  lots: readonly DraftLot[],
  selected: string | null,
  /** The shapes that have to be fixed before publishing. */
  marked: ReadonlySet<string> = new Set(),
): MapLot[] {
  return lots.map(({ key, lotId, lotName, shape }) => ({
    id: key,
    name: lotName ?? '',
    shape,
    mark: key === selected ? 'selected' : lotId === null || marked.has(key) ? 'problem' : undefined,
  }));
}
