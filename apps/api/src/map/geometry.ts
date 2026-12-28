import { type SQL, sql } from 'drizzle-orm';
import { customType, type PgColumn } from 'drizzle-orm/pg-core';

/** Longitude, then latitude, as GeoJSON has it. */
export type Position = readonly [longitude: number, latitude: number];

export interface PointShape {
  readonly type: 'Point';
  readonly coordinates: Position;
}

/** The first ring is the outline, and its last position repeats the first. */
export interface PolygonShape {
  readonly type: 'Polygon';
  readonly coordinates: readonly (readonly Position[])[];
}

export interface LineShape {
  readonly type: 'LineString';
  readonly coordinates: readonly Position[];
}

/** Separate positions whose order means something, such as the corners of an image. */
export interface PositionsShape {
  readonly type: 'MultiPoint';
  readonly coordinates: readonly Position[];
}

export type Shape = PointShape | PolygonShape | LineShape | PositionsShape;

/**
 * The one column type for shapes (DB-13): GeoJSON in, a PostGIS geometry in
 * SRID 4326 inside the database. PostGIS answers in its own binary form, so
 * read a shape with `asGeoJson(column)`, never by selecting the column itself.
 */
const geometry = customType<{ data: Shape; driverData: string }>({
  dataType: () => 'geometry(Geometry, 4326)',
  toDriver: (shape) => sql`ST_SetSRID(ST_GeomFromGeoJSON(${JSON.stringify(shape)}), 4326)`,
  fromDriver: () => {
    throw new Error('Read a shape with asGeoJson(column), not by selecting the column.');
  },
});

/** A shape column that holds these kinds of shape. Its table still needs `isShape` as a check. */
export const shape = <T extends Shape>() => geometry().$type<T>();

/** A column made by `shape<T>()`. */
type ShapeColumn<T extends Shape> = PgColumn & { readonly _: { readonly data: T } };

/** The shape as GeoJSON, to about a centimetre. */
export function asGeoJson<T extends Shape>(column: ShapeColumn<T>): SQL<T> {
  return sql<T>`ST_AsGeoJSON(${column}, 7)::json`;
}

/** The database's own check on what a shape column holds. */
export function isShape(column: PgColumn, ...types: readonly Shape['type'][]): SQL {
  const names = types.map((type) => `'${type.toUpperCase()}'`).join(', ');
  return sql`GeometryType(${column}) IN (${sql.raw(names)}) AND NOT ST_IsEmpty(${column})`;
}
