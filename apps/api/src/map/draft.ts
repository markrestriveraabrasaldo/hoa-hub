import { and, asc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { lots } from '../auth/auth.schema.js';
import type { HoaData } from '../auth/hoa-scope.js';
import {
  asGeoJson,
  type LineShape,
  type PointShape,
  type PolygonShape,
  type PositionsShape,
} from './geometry.js';
import { claimPictures } from './map-files.js';
import { LotDrawnTwiceError, LotNotOnListError } from './map-errors.js';
import type { PlanInput, SaveInput } from './map-input.js';
import {
  mapLots,
  mapPlaces,
  mapRoads,
  mapVersions,
  type PlaceType,
  planImages,
} from './map.schema.js';

export interface DraftLot {
  readonly key: string;
  /** Empty for a shape that has no lot yet, and for one whose lot was removed. */
  readonly lotId: number | null;
  /** A name with no `lotId` is the name of the lot that was removed. */
  readonly lotName: string | null;
  readonly street: string | null;
  readonly shape: PointShape | PolygonShape;
}

export interface DraftPlace {
  readonly key: string;
  readonly type: PlaceType;
  readonly name: string;
  readonly openingHours: string | null;
  readonly note: string | null;
  readonly isMainGate: boolean;
  /** For `map-editor/files/:key`. */
  readonly photoKey: string | null;
  readonly shape: PointShape;
}

export interface DraftRoad {
  readonly key: string;
  readonly name: string | null;
  readonly shape: LineShape;
}

/** The subdivision plan under the draft, to trace over. */
export interface DraftPlan {
  readonly fileKey: string;
  readonly corners: PositionsShape;
  readonly opacityPercent: number;
}

export interface DraftShapes {
  readonly lots: readonly DraftLot[];
  readonly places: readonly DraftPlace[];
  readonly roads: readonly DraftRoad[];
  readonly plan: DraftPlan | null;
}

export interface Draft {
  readonly id: number;
  readonly revision: string;
}

/** The HOA's draft. Locked until the transaction ends. */
export async function findDraft(data: HoaData): Promise<Draft | undefined> {
  const [draft] = await data.tx
    .select({ id: mapVersions.id, revision: mapVersions.revision })
    .from(mapVersions)
    .where(data.owns(mapVersions, eq(mapVersions.status, 'draft')))
    .for('update');
  return draft;
}

/** Starts a draft as a copy of the published map, or empty when nothing is published (design Decision 3). */
export async function startDraft(data: HoaData): Promise<Draft> {
  const { tx, hoaId } = data;
  const [draft] = await tx
    .insert(mapVersions)
    .values({ hoaId, status: 'draft' })
    .returning({ id: mapVersions.id, revision: mapVersions.revision });
  if (draft === undefined) {
    throw new Error('The database did not return the new draft.');
  }
  const [published] = await tx
    .select({ id: mapVersions.id })
    .from(mapVersions)
    .where(data.owns(mapVersions, eq(mapVersions.status, 'published')));
  if (published !== undefined) {
    await copyShapes(data, published.id, draft.id);
  }
  return draft;
}

/** Copies what is drawn on one version to another. Inside the database, so that thousands of shapes never leave it. */
export async function copyShapes(
  { tx, hoaId }: HoaData,
  fromId: number,
  toId: number,
): Promise<void> {
  await tx.execute(sql`
    INSERT INTO ${mapLots} (hoa_id, version_id, key, lot_id, lot_name, shape, street)
    SELECT hoa_id, ${toId}, key, lot_id, lot_name, shape, street
    FROM ${mapLots} WHERE hoa_id = ${hoaId} AND version_id = ${fromId}`);
  await tx.execute(sql`
    INSERT INTO ${mapPlaces} (hoa_id, version_id, key, type, name, shape, photo_key, opening_hours, note, is_main_gate)
    SELECT hoa_id, ${toId}, key, type, name, shape, photo_key, opening_hours, note, is_main_gate
    FROM ${mapPlaces} WHERE hoa_id = ${hoaId} AND version_id = ${fromId}`);
  await tx.execute(sql`
    INSERT INTO ${mapRoads} (hoa_id, version_id, key, name, shape)
    SELECT hoa_id, ${toId}, key, name, shape
    FROM ${mapRoads} WHERE hoa_id = ${hoaId} AND version_id = ${fromId}`);
  await tx.execute(sql`
    INSERT INTO ${planImages} (hoa_id, version_id, file_key, corners, opacity_percent)
    SELECT hoa_id, ${toId}, file_key, corners, opacity_percent
    FROM ${planImages} WHERE hoa_id = ${hoaId} AND version_id = ${fromId}`);
}

/** Takes the shapes whose lot was removed from the lot list off a version that members will see. */
export async function dropRemovedLots(data: HoaData, versionId: number): Promise<void> {
  await data.tx
    .delete(mapLots)
    .where(
      data.owns(
        mapLots,
        and(eq(mapLots.versionId, versionId), isNull(mapLots.lotId), isNotNull(mapLots.lotName)),
      ),
    );
}

/** Everything drawn on one version. Not paged: a map is drawn whole. */
export async function readShapes(data: HoaData, versionId: number): Promise<DraftShapes> {
  const { tx } = data;
  const [plan] = await tx
    .select({
      fileKey: planImages.fileKey,
      corners: asGeoJson(planImages.corners),
      opacityPercent: planImages.opacityPercent,
    })
    .from(planImages)
    .where(data.owns(planImages, eq(planImages.versionId, versionId)));
  return {
    plan: plan ?? null,
    lots: await tx
      .select({
        key: mapLots.key,
        lotId: mapLots.lotId,
        // The lot may have been renamed after it was linked.
        lotName: sql<string | null>`coalesce(${lots.name}, ${mapLots.lotName})`,
        street: mapLots.street,
        shape: asGeoJson(mapLots.shape),
      })
      .from(mapLots)
      .leftJoin(lots, eq(lots.id, mapLots.lotId))
      .where(data.owns(mapLots, eq(mapLots.versionId, versionId)))
      .orderBy(asc(mapLots.id)),
    places: await tx
      .select({
        key: mapPlaces.key,
        type: mapPlaces.type,
        name: mapPlaces.name,
        openingHours: mapPlaces.openingHours,
        note: mapPlaces.note,
        isMainGate: mapPlaces.isMainGate,
        photoKey: mapPlaces.photoKey,
        shape: asGeoJson(mapPlaces.shape),
      })
      .from(mapPlaces)
      .where(data.owns(mapPlaces, eq(mapPlaces.versionId, versionId)))
      .orderBy(asc(mapPlaces.id)),
    roads: await tx
      .select({ key: mapRoads.key, name: mapRoads.name, shape: asGeoJson(mapRoads.shape) })
      .from(mapRoads)
      .where(data.owns(mapRoads, eq(mapRoads.versionId, versionId)))
      .orderBy(asc(mapRoads.id)),
  };
}

/** Puts one save's changes on the draft. */
export async function applySave(
  data: HoaData,
  versionId: number,
  { lots: savedLots, places, roads, plan, removed }: SaveInput,
): Promise<void> {
  const { tx } = data;
  if (removed.length > 0) {
    for (const table of [mapLots, mapPlaces, mapRoads]) {
      await tx
        .delete(table)
        .where(data.owns(table, and(eq(table.versionId, versionId), inArray(table.key, removed))));
    }
  }
  if (savedLots.length > 0) {
    await saveLots(data, versionId, savedLots);
  }
  if (places.length > 0) {
    await savePlaces(data, versionId, places);
  }
  if (roads.length > 0) {
    await tx
      .insert(mapRoads)
      .values(roads.map((road) => ({ ...road, hoaId: data.hoaId, versionId })))
      .onConflictDoUpdate({
        target: [mapRoads.versionId, mapRoads.key],
        set: { name: sql`excluded.name`, shape: sql`excluded.shape` },
      });
  }
  if (plan !== undefined) {
    await savePlan(data, versionId, plan);
  }
}

async function savePlan(data: HoaData, versionId: number, plan: PlanInput | null): Promise<void> {
  const { tx, hoaId } = data;
  if (plan === null) {
    await tx.delete(planImages).where(data.owns(planImages, eq(planImages.versionId, versionId)));
    return;
  }
  await claimPictures(data, 'plan', [plan.fileKey]);
  await tx
    .insert(planImages)
    .values({ ...plan, hoaId, versionId })
    .onConflictDoUpdate({ target: planImages.versionId, set: plan });
}

async function saveLots(
  data: HoaData,
  versionId: number,
  shapes: SaveInput['lots'],
): Promise<void> {
  const { tx, hoaId } = data;
  const lotIds = shapes.flatMap(({ lotId }) => lotId ?? []);
  const names = await lotNames(data, lotIds);

  // Every saved shape lets go of its lot first, so two shapes can trade lots.
  // A shape whose lot was removed has no `lot_id` and keeps that lot's name.
  await tx
    .update(mapLots)
    .set({ lotId: null, lotName: null })
    .where(
      data.owns(
        mapLots,
        and(
          eq(mapLots.versionId, versionId),
          isNotNull(mapLots.lotId),
          inArray(
            mapLots.key,
            shapes.map(({ key }) => key),
          ),
        ),
      ),
    );
  await refuseSecondShape(data, versionId, lotIds, names);

  await tx
    .insert(mapLots)
    .values(
      shapes.map((shape) => ({
        ...shape,
        hoaId,
        versionId,
        lotName: shape.lotId === null ? null : (names.get(shape.lotId) ?? null),
      })),
    )
    .onConflictDoUpdate({
      target: [mapLots.versionId, mapLots.key],
      set: {
        lotId: sql`excluded.lot_id`,
        lotName: sql`coalesce(excluded.lot_name, ${mapLots.lotName})`,
        street: sql`excluded.street`,
        shape: sql`excluded.shape`,
      },
    });
}

/** The names of these lots. Refuses a lot that is not on this HOA's list. */
async function lotNames(
  data: HoaData,
  lotIds: readonly number[],
): Promise<ReadonlyMap<number, string>> {
  if (lotIds.length === 0) {
    return new Map();
  }
  const found = await data.tx
    .select({ id: lots.id, name: lots.name })
    .from(lots)
    .where(data.owns(lots, inArray(lots.id, [...lotIds])))
    // Nobody can take a lot off the list until this save is done.
    .for('key share');
  const names = new Map(found.map(({ id, name }) => [id, name]));
  if (lotIds.some((id) => !names.has(id))) {
    throw new LotNotOnListError();
  }
  return names;
}

async function refuseSecondShape(
  data: HoaData,
  versionId: number,
  lotIds: readonly number[],
  names: ReadonlyMap<number, string>,
): Promise<void> {
  if (lotIds.length === 0) {
    return;
  }
  const [drawn] = await data.tx
    .select({ lotId: mapLots.lotId })
    .from(mapLots)
    .where(
      data.owns(
        mapLots,
        and(eq(mapLots.versionId, versionId), inArray(mapLots.lotId, [...lotIds])),
      ),
    )
    .limit(1);
  const twice = drawn?.lotId ?? lotIds.find((id, index) => lotIds.indexOf(id) !== index);
  if (twice !== undefined) {
    throw new LotDrawnTwiceError(names.get(twice) ?? 'This lot');
  }
}

async function savePlaces(
  data: HoaData,
  versionId: number,
  places: SaveInput['places'],
): Promise<void> {
  const { tx, hoaId } = data;
  await claimPictures(
    data,
    'photo',
    places.flatMap(({ photoKey }) => photoKey ?? []),
  );
  if (places.some(({ isMainGate }) => isMainGate)) {
    // The new main gate takes the mark from the old one.
    await tx
      .update(mapPlaces)
      .set({ isMainGate: false })
      .where(
        data.owns(
          mapPlaces,
          and(eq(mapPlaces.versionId, versionId), eq(mapPlaces.isMainGate, true)),
        ),
      );
  }
  await tx
    .insert(mapPlaces)
    .values(places.map((place) => ({ ...place, hoaId, versionId })))
    .onConflictDoUpdate({
      target: [mapPlaces.versionId, mapPlaces.key],
      set: {
        type: sql`excluded.type`,
        name: sql`excluded.name`,
        openingHours: sql`excluded.opening_hours`,
        note: sql`excluded.note`,
        isMainGate: sql`excluded.is_main_gate`,
        photoKey: sql`excluded.photo_key`,
        shape: sql`excluded.shape`,
      },
    });
}
