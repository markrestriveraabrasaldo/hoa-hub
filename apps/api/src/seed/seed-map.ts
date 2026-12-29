import sharp from 'sharp';
import type { Transaction } from '../auth/hoa-scope.js';
import { newFileKey } from '../files/file-storage.js';
import type { PolygonShape, Position } from '../map/geometry.js';
import {
  mapFiles,
  mapLots,
  mapPlaces,
  mapRoads,
  mapVersions,
  planImages,
} from '../map/map.schema.js';
import type { SeededHoa } from './seed-billing.js';
import type { Metres, SeedMap } from './seed-data.js';

const LOT_WIDTH = 10;
const LOT_DEPTH = 20;
const METRES_PER_DEGREE = 111_320;

// The made-up plan: how much ground it covers around the middle, and its size.
const PLAN_REACH: Metres = [70, 45];
const PIXELS_PER_METRE = 8;
const PLAN_OPACITY_PERCENT = 60;

/** A plan image to store once the transaction that points at it is done (API-15). */
export interface PlanFile {
  readonly key: string;
  readonly content: Uint8Array;
}

/** Publishes the first version of one seeded HOA's map. Gives back its plan, if it has one. */
export async function seedMap(
  tx: Transaction,
  { hoaId, adminId, lotIdByName }: SeededHoa,
  map: SeedMap,
  now: Date,
): Promise<PlanFile | undefined> {
  const [version] = await tx
    .insert(mapVersions)
    .values({
      hoaId,
      status: 'published',
      number: 1,
      publishedByAccountId: adminId,
      publishedAt: now,
    })
    .returning({ id: mapVersions.id });
  if (version === undefined) {
    throw new Error('The database did not return the new map.');
  }
  const owned = { hoaId, versionId: version.id };
  const place = (at: Metres): Position => toPosition(map.middle, at);

  await tx.insert(mapLots).values(
    map.lots.map(({ lot, street, at, drawnAs }) => {
      const lotId = lotIdByName.get(lot);
      if (lotId === undefined) {
        throw new Error(`Seed data maps a lot that the HOA does not have: ${lot}`);
      }
      return {
        ...owned,
        lotId,
        lotName: lot,
        street,
        shape:
          drawnAs === 'pin'
            ? { type: 'Point' as const, coordinates: place(at) }
            : lotShape(map.middle, at),
      };
    }),
  );
  await tx.insert(mapPlaces).values(
    map.places.map(({ at, ...details }) => ({
      ...owned,
      ...details,
      shape: { type: 'Point' as const, coordinates: place(at) },
    })),
  );
  await tx.insert(mapRoads).values(
    map.roads.map(({ name, line }) => ({
      ...owned,
      name,
      shape: { type: 'LineString' as const, coordinates: line.map(place) },
    })),
  );

  if (!map.hasPlan) {
    return undefined;
  }
  const plan = { key: newFileKey(), content: await drawPlan(map) };
  const [east, north] = PLAN_REACH;
  await tx.insert(mapFiles).values({ hoaId, key: plan.key, kind: 'plan', unusedSince: null });
  await tx.insert(planImages).values({
    ...owned,
    fileKey: plan.key,
    corners: {
      type: 'MultiPoint',
      coordinates: [
        place([-east, north]),
        place([east, north]),
        place([east, -north]),
        place([-east, -north]),
      ],
    },
    opacityPercent: PLAN_OPACITY_PERCENT,
  });
  return plan;
}

function toPosition([longitude, latitude]: Position, [east, north]: Metres): Position {
  const metresPerDegreeEast = METRES_PER_DEGREE * Math.cos((latitude * Math.PI) / 180);
  return [longitude + east / metresPerDegreeEast, latitude + north / METRES_PER_DEGREE];
}

function lotShape(middle: Position, [east, north]: Metres): PolygonShape {
  const corner = (right: number, up: number): Position =>
    toPosition(middle, [east + (right * LOT_WIDTH) / 2, north + (up * LOT_DEPTH) / 2]);
  return {
    type: 'Polygon',
    coordinates: [[corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1), corner(-1, -1)]],
  };
}

/** A made-up subdivision plan with this map's lots and roads, as a PNG. */
function drawPlan(map: SeedMap): Promise<Buffer> {
  const [east, north] = PLAN_REACH;
  const lots = map.lots.map(
    ({ at: [x, y] }) =>
      `<rect x="${x - LOT_WIDTH / 2}" y="${-y - LOT_DEPTH / 2}" width="${LOT_WIDTH}" height="${LOT_DEPTH}" fill="none" stroke="#333333" stroke-width="0.4"/>`,
  );
  const roads = map.roads.map(
    ({ line }) =>
      `<polyline points="${line.map(([x, y]) => `${x},${-y}`).join(' ')}" fill="none" stroke="#bbbbbb" stroke-width="6"/>`,
  );
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-east} ${-north} ${east * 2} ${north * 2}" width="${east * 2 * PIXELS_PER_METRE}" height="${north * 2 * PIXELS_PER_METRE}"><rect x="${-east}" y="${-north}" width="100%" height="100%" fill="#ffffff"/>${roads.join('')}${lots.join('')}</svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}
