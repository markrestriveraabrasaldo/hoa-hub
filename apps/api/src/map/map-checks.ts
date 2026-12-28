import { sql } from 'drizzle-orm';
import type { HoaData } from '../auth/hoa-scope.js';
import { mapLots, mapPlaces, mapRoads } from './map.schema.js';

/**
 * What a draft must be before members see it (design Decision 4). The editor
 * asks for the same list after each save, so there is one set of rules.
 */

const MAX_NAME = 60;
const MAX_NOTE = 300;
/** Lots may lie over each other this much, because nobody traces perfectly. */
const OVERLAP_SQUARE_METRES = 1;
const FAR_METRES = 2000;

/** Something that keeps the draft from being published. The keys name shapes on the draft. */
export type MapProblem =
  | {
      readonly kind: 'lot_crosses_itself' | 'lot_not_linked' | 'place_name' | 'place_note';
      readonly key: string;
    }
  | { readonly kind: 'lots_overlap'; readonly key: string; readonly otherKey: string };

export interface MapCheck {
  readonly problems: readonly MapProblem[];
  /** The keys of shapes far from the rest. An editor may confirm that they are right. */
  readonly farAway: readonly string[];
}

/** Shapes whose lot was taken off the lot list are left out: they are not published. */
export async function checkMap(data: HoaData, versionId: number): Promise<MapCheck> {
  return {
    problems: [
      ...(await lotProblems(data, versionId)),
      ...(await overlaps(data, versionId)),
      ...(await placeProblems(data, versionId)),
    ],
    farAway: await farAway(data, versionId),
  };
}

const isOnVersion = ({ hoaId }: HoaData, versionId: number) =>
  sql`hoa_id = ${hoaId} AND version_id = ${versionId}`;
/** A shape with a name and no lot is one whose lot was removed. */
const IS_KEPT = sql`(lot_id IS NOT NULL OR lot_name IS NULL)`;

async function lotProblems(data: HoaData, versionId: number): Promise<MapProblem[]> {
  const { rows } = await data.tx.execute<{ key: string; crosses: boolean; unlinked: boolean }>(sql`
    SELECT key, NOT ST_IsValid(shape) AS crosses, lot_id IS NULL AS unlinked
    FROM ${mapLots}
    WHERE ${isOnVersion(data, versionId)} AND ${IS_KEPT}
      AND (lot_id IS NULL OR NOT ST_IsValid(shape))
    ORDER BY id`);
  return rows.flatMap(({ key, crosses, unlinked }): MapProblem[] => [
    ...(crosses ? [{ kind: 'lot_crosses_itself' as const, key }] : []),
    ...(unlinked ? [{ kind: 'lot_not_linked' as const, key }] : []),
  ]);
}

async function overlaps(data: HoaData, versionId: number): Promise<MapProblem[]> {
  // Materialized, so that no shape that crosses itself reaches ST_Intersection, which would fail.
  const { rows } = await data.tx.execute<{ key: string; other_key: string }>(sql`
    WITH traced AS MATERIALIZED (
      SELECT id, key, shape
      FROM ${mapLots}
      WHERE ${isOnVersion(data, versionId)} AND ${IS_KEPT}
        AND GeometryType(shape) = 'POLYGON' AND ST_IsValid(shape)
    )
    SELECT one.key, other.key AS other_key
    FROM traced one
    JOIN traced other ON one.id < other.id AND one.shape && other.shape
    WHERE ST_Area(ST_Intersection(one.shape, other.shape)::geography) > ${OVERLAP_SQUARE_METRES}
    ORDER BY one.id, other.id`);
  return rows.map(({ key, other_key: otherKey }) => ({ kind: 'lots_overlap', key, otherKey }));
}

async function placeProblems(data: HoaData, versionId: number): Promise<MapProblem[]> {
  const { rows } = await data.tx.execute<{ key: string; bad_name: boolean; bad_note: boolean }>(sql`
    SELECT key, bad_name, bad_note
    FROM (
      SELECT id, key,
        char_length(btrim(name)) NOT BETWEEN 1 AND ${MAX_NAME} AS bad_name,
        coalesce(char_length(note), 0) > ${MAX_NOTE} AS bad_note
      FROM ${mapPlaces}
      WHERE ${isOnVersion(data, versionId)}
    ) checked
    WHERE bad_name OR bad_note
    ORDER BY id`);
  return rows.flatMap(({ key, bad_name: badName, bad_note: badNote }): MapProblem[] => [
    ...(badName ? [{ kind: 'place_name' as const, key }] : []),
    ...(badNote ? [{ kind: 'place_note' as const, key }] : []),
  ]);
}

/** The middle is the median, so one pin that went astray does not pull it away from the rest. */
async function farAway(data: HoaData, versionId: number): Promise<string[]> {
  const { rows } = await data.tx.execute<{ key: string }>(sql`
    WITH drawn AS MATERIALIZED (
      SELECT key, shape FROM ${mapLots} WHERE ${isOnVersion(data, versionId)} AND ${IS_KEPT}
      UNION ALL
      SELECT key, shape FROM ${mapPlaces} WHERE ${isOnVersion(data, versionId)}
      UNION ALL
      SELECT key, shape FROM ${mapRoads} WHERE ${isOnVersion(data, versionId)}
    ),
    middle AS (
      SELECT ST_SetSRID(ST_MakePoint(
        percentile_cont(0.5) WITHIN GROUP (ORDER BY ST_X(ST_Centroid(shape))),
        percentile_cont(0.5) WITHIN GROUP (ORDER BY ST_Y(ST_Centroid(shape)))
      ), 4326) AS point
      FROM drawn
    )
    SELECT key
    FROM drawn, middle
    WHERE EXISTS (
      SELECT FROM ST_DumpPoints(drawn.shape) corner
      WHERE ST_DistanceSphere(corner.geom, middle.point) > ${FAR_METRES}
    )
    ORDER BY key`);
  return rows.map(({ key }) => key);
}
