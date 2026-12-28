import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createHoa, type TestHoa } from '../../test/hoas.js';
import { openTestDatabase } from '../../test/test-database.js';
import { accounts, lots } from '../auth/auth.schema.js';
import type { Transaction } from '../auth/hoa-scope.js';
import { asGeoJson, type PolygonShape, type Position } from './geometry.js';
import {
  mapEditLocks,
  mapFiles,
  mapLots,
  mapPlaces,
  mapRoads,
  mapVersions,
  planImages,
} from './map.schema.js';

const testDatabase = openTestDatabase();

type NewVersion = typeof mapVersions.$inferInsert;
type NewMapLot = typeof mapLots.$inferInsert;
type NewPlace = typeof mapPlaces.$inferInsert;

const PIN = { type: 'Point', coordinates: [120.735, 15.205] } as const;
const ROAD = {
  type: 'LineString',
  coordinates: [
    [120.735, 15.205],
    [120.736, 15.205],
  ],
} as const;
const CORNERS: readonly Position[] = [
  [120.735, 15.206],
  [120.736, 15.206],
  [120.736, 15.205],
  [120.735, 15.205],
];
const SQUARE: PolygonShape = {
  type: 'Polygon',
  coordinates: [[...CORNERS, [120.735, 15.206]]],
};

/** Runs one insert in its own transaction. Gives back the rule that stopped it, or nothing. */
async function rejectedBy(
  work: (tx: Transaction) => Promise<unknown>,
): Promise<string | undefined> {
  try {
    await testDatabase.across(work);
  } catch (error) {
    const cause = error instanceof Error ? error.cause : undefined;
    return cause !== null && typeof cause === 'object' && 'constraint' in cause
      ? String(cause.constraint)
      : `no constraint named: ${String(error)}`;
  }
  return undefined;
}

let greenfield: TestHoa;
let westwood: TestHoa;
let anaId: number;
let lotId: number;
let draftId: number;

beforeEach(async () => {
  await testDatabase.reset();
  greenfield = await createHoa(testDatabase, 'Greenfield Homes', ['Lot 5', 'Lot 6']);
  westwood = await createHoa(testDatabase, 'Westwood HOA', ['Lot 5']);
  lotId = greenfield.lotIds[0] ?? 0;
  const [ana] = await testDatabase.db
    .insert(accounts)
    .values({ name: 'Ana Reyes', email: 'ana.reyes@hoa-hub.test' })
    .returning({ id: accounts.id });
  anaId = ana?.id ?? 0;
  draftId = await addVersion({ hoaId: greenfield.hoaId, status: 'draft' });
});

afterAll(async () => {
  await testDatabase.close();
});

async function addVersion(version: NewVersion): Promise<number> {
  const [added] = await testDatabase.across((tx) =>
    tx.insert(mapVersions).values(version).returning({ id: mapVersions.id }),
  );
  return added?.id ?? 0;
}

function published(number: number, changes: Partial<NewVersion> = {}): NewVersion {
  return {
    hoaId: greenfield.hoaId,
    status: 'published',
    number,
    publishedByAccountId: anaId,
    publishedAt: new Date(),
    ...changes,
  };
}

function mapLot(changes: Partial<NewMapLot> = {}): NewMapLot {
  return {
    hoaId: greenfield.hoaId,
    versionId: draftId,
    lotId,
    lotName: 'Lot 5',
    shape: SQUARE,
    ...changes,
  };
}

function place(changes: Partial<NewPlace> = {}): NewPlace {
  return {
    hoaId: greenfield.hoaId,
    versionId: draftId,
    type: 'gate',
    name: 'North Gate',
    shape: PIN,
    ...changes,
  };
}

// Each adds one row, and gives back the rule that stopped it, or nothing.
const versionRefusedBy = (version: NewVersion) =>
  rejectedBy((tx) => tx.insert(mapVersions).values(version));
const mapLotRefusedBy = (changes: Partial<NewMapLot> = {}) =>
  rejectedBy((tx) => tx.insert(mapLots).values(mapLot(changes)));
const placeRefusedBy = (changes: Partial<NewPlace>) =>
  rejectedBy((tx) => tx.insert(mapPlaces).values(place(changes)));
const lockRefusedBy = (hoaId: number) =>
  rejectedBy((tx) => tx.insert(mapEditLocks).values({ hoaId, accountId: anaId }));
const planRefusedBy = (corners: readonly Position[]) =>
  rejectedBy(async (tx) =>
    tx.insert(planImages).values({
      hoaId: greenfield.hoaId,
      versionId: draftId,
      fileKey: await addFile(tx, greenfield, 'plan'),
      corners: { type: 'MultiPoint', coordinates: corners },
      opacityPercent: 60,
    }),
  );

async function addFile(tx: Transaction, { hoaId }: TestHoa, kind: 'plan' | 'photo') {
  const key = randomUUID();
  await tx.insert(mapFiles).values({ hoaId, key, kind });
  return key;
}

describe('map versions', () => {
  it('allows one draft and one published version for each HOA', async () => {
    expect(await versionRefusedBy(published(1))).toBeUndefined();
    expect(await versionRefusedBy({ hoaId: greenfield.hoaId, status: 'draft' })).toBe(
      'map_versions_one_draft',
    );
    expect(await versionRefusedBy(published(2))).toBe('map_versions_one_published');
    expect(await versionRefusedBy({ hoaId: westwood.hoaId, status: 'draft' })).toBeUndefined();
    expect(await versionRefusedBy(published(1, { hoaId: westwood.hoaId }))).toBeUndefined();
  });

  it('keeps every earlier version, each with its own number', async () => {
    expect(await versionRefusedBy(published(1, { status: 'superseded' }))).toBeUndefined();
    expect(await versionRefusedBy(published(2, { status: 'superseded' }))).toBeUndefined();
    expect(await versionRefusedBy(published(2, { status: 'superseded' }))).toBe(
      'map_versions_hoa_id_number_unique',
    );
  });

  it('knows who published a version and when, and a draft has neither', async () => {
    expect(await versionRefusedBy(published(1, { publishedByAccountId: null }))).toBe(
      'map_versions_published_is_complete',
    );
    expect(await versionRefusedBy({ hoaId: westwood.hoaId, status: 'draft', number: 1 })).toBe(
      'map_versions_published_is_complete',
    );
  });
});

describe('lots on the map', () => {
  it('gives a shape and a pin back as the GeoJSON that went in', async () => {
    await testDatabase.across((tx) =>
      tx.insert(mapLots).values([mapLot(), mapLot({ lotId: null, lotName: null, shape: PIN })]),
    );

    const rows = await testDatabase.across((tx) =>
      tx
        .select({ shape: asGeoJson(mapLots.shape) })
        .from(mapLots)
        .orderBy(mapLots.id),
    );

    expect(rows).toEqual([{ shape: SQUARE }, { shape: PIN }]);
  });

  it('links a lot at most once in a version', async () => {
    const firstVersion = await addVersion(published(1));

    expect(await mapLotRefusedBy()).toBeUndefined();
    expect(await mapLotRefusedBy()).toBe('map_lots_version_id_lot_id_unique');
    expect(await mapLotRefusedBy({ versionId: firstVersion })).toBeUndefined();
    // Two new shapes that are not linked yet.
    expect(await mapLotRefusedBy({ lotId: null, lotName: null })).toBeUndefined();
    expect(await mapLotRefusedBy({ lotId: null, lotName: null })).toBeUndefined();
  });

  it("refuses another HOA's lot, and another HOA's version", async () => {
    const westwoodDraft = await addVersion({ hoaId: westwood.hoaId, status: 'draft' });

    expect(await mapLotRefusedBy({ lotId: westwood.lotIds[0] ?? 0 })).toBe(
      'map_lots_lot_in_same_hoa',
    );
    expect(await mapLotRefusedBy({ versionId: westwoodDraft })).toBe(
      'map_lots_version_in_same_hoa',
    );
  });

  it('refuses a line', async () => {
    const line = await rejectedBy((tx) =>
      tx.execute(
        // The types refuse this, so it is written by hand.
        `INSERT INTO map_lots (hoa_id, version_id, shape) VALUES (${greenfield.hoaId}, ${draftId}, 'SRID=4326;LINESTRING(0 0, 1 1)')`,
      ),
    );

    expect(line).toBe('map_lots_shape_valid');
  });

  it('keeps the shape and its name when the lot is removed from the lot list', async () => {
    await testDatabase.across((tx) => tx.insert(mapLots).values(mapLot()));

    await testDatabase.across((tx) => tx.delete(lots).where(eq(lots.id, lotId)));

    const rows = await testDatabase.across((tx) =>
      tx
        .select({ hoaId: mapLots.hoaId, lotId: mapLots.lotId, lotName: mapLots.lotName })
        .from(mapLots),
    );
    expect(rows).toEqual([{ hoaId: greenfield.hoaId, lotId: null, lotName: 'Lot 5' }]);
  });
});

describe('places, roads, the plan and the lock', () => {
  it('allows one main gate, and only a gate can be it', async () => {
    expect(await placeRefusedBy({ isMainGate: true })).toBeUndefined();
    expect(await placeRefusedBy({ name: 'South Gate' })).toBeUndefined();
    expect(await placeRefusedBy({ name: 'South Gate', isMainGate: true })).toBe(
      'map_places_one_main_gate',
    );
    expect(await placeRefusedBy({ type: 'pool', name: 'Pool', isMainGate: true })).toBe(
      'map_places_main_gate_is_gate',
    );
  });

  it('refuses a place, a road or a plan on the version of another HOA', async () => {
    const owned = { hoaId: westwood.hoaId, versionId: draftId };
    const plan = {
      ...owned,
      fileKey: await testDatabase.across((tx) => addFile(tx, westwood, 'plan')),
      corners: { type: 'MultiPoint' as const, coordinates: CORNERS },
      opacityPercent: 60,
    };

    expect(await rejectedBy((tx) => tx.insert(mapPlaces).values(place(owned)))).toBe(
      'map_places_version_in_same_hoa',
    );
    expect(await rejectedBy((tx) => tx.insert(mapRoads).values({ ...owned, shape: ROAD }))).toBe(
      'map_roads_version_in_same_hoa',
    );
    expect(await rejectedBy((tx) => tx.insert(planImages).values(plan))).toBe(
      'plan_images_version_in_same_hoa',
    );
  });

  it('holds one plan for a version, with four corners in order', async () => {
    expect(await planRefusedBy(CORNERS.slice(0, 3))).toBe('plan_images_corners_valid');
    expect(await planRefusedBy(CORNERS)).toBeUndefined();
    expect(await planRefusedBy(CORNERS)).toBe('plan_images_version_id_unique');
    const [plan] = await testDatabase.across((tx) =>
      tx.select({ corners: asGeoJson(planImages.corners) }).from(planImages),
    );
    expect(plan?.corners.coordinates).toEqual(CORNERS);
  });

  it('refuses a plan or a photo of another HOA, and to forget one that is shown', async () => {
    const [own, foreign] = await testDatabase.across(async (tx) => [
      await addFile(tx, greenfield, 'photo'),
      await addFile(tx, westwood, 'photo'),
    ]);

    expect(await placeRefusedBy({ photoKey: foreign })).toBe('map_places_photo_in_same_hoa');
    expect(await placeRefusedBy({ photoKey: randomUUID() })).toBe('map_places_photo_in_same_hoa');
    expect(await placeRefusedBy({ photoKey: own })).toBeUndefined();
    expect(await rejectedBy((tx) => tx.delete(mapFiles).where(eq(mapFiles.key, own ?? '')))).toBe(
      'map_places_photo_in_same_hoa',
    );
  });

  it('has one lock for each HOA', async () => {
    expect(await lockRefusedBy(greenfield.hoaId)).toBeUndefined();
    expect(await lockRefusedBy(greenfield.hoaId)).toBe('map_edit_locks_hoa_id_unique');
    expect(await lockRefusedBy(westwood.hoaId)).toBeUndefined();
  });
});
