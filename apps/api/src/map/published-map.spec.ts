import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAccount, signInCookie } from '../../test/accounts.js';
import { createHoa, requestedBy, signedInAs, type TestHoa } from '../../test/hoas.js';
import { startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { accounts, lots, memberships } from '../auth/auth.schema.js';
import type { LineShape, PointShape, PositionsShape } from './geometry.js';
import { mapFiles, mapLots, mapPlaces, mapRoads, mapVersions, planImages } from './map.schema.js';

const database = openTestDatabase();
let testApp: TestApp;
let greenfield: TestHoa;
let riverside: TestHoa;
/** An admin, who published the maps. */
let ana: { accountId: number; cookie: string };
/** An owner of Lot 1. */
let maria: { accountId: number; cookie: string };

const PIN: PointShape = { type: 'Point', coordinates: [120.735, 15.205] };
const ROAD: LineShape = {
  type: 'LineString',
  coordinates: [
    [120.735, 15.205],
    [120.736, 15.205],
  ],
};
const CORNERS: PositionsShape = {
  type: 'MultiPoint',
  coordinates: [
    [120.73, 15.21],
    [120.74, 15.21],
    [120.74, 15.2],
    [120.73, 15.2],
  ],
};
const NOT_FOUND = { status: 404, body: { code: 'not_found' } };

beforeAll(async () => {
  testApp = await startTestApp();
});

beforeEach(async () => {
  await database.reset();
  greenfield = await createHoa(database, 'Greenfield Village', ['Lot 1', 'Lot 2']);
  riverside = await createHoa(database, 'Riverside Homes', ['Lot 1']);
  const [home = 0] = greenfield.lotIds;
  const { hoaId } = greenfield;
  ana = await signedInAs(database, testApp.auth, { name: 'Ana Cruz', role: 'hoa_admin', hoaId });
  maria = await signedInAs(database, testApp.auth, {
    name: 'Maria Lim',
    role: 'hoa_member',
    hoaId,
    lotId: home,
  });
});

afterAll(async () => {
  await testApp.close();
  await database.close();
});

const address = (hoa = greenfield) => `hoas/${String(hoa.hoaId)}/map`;
const view = (cookie: string, hoa = greenfield) => testApp.send('GET', address(hoa), { cookie });
const photo = (cookie: string, placeKey: string, hoa = greenfield) =>
  testApp.send('GET', `${address(hoa)}/places/${placeKey}/photo`, { cookie });

const routeTo = (cookie: string, lotKey: string, from = '', hoa = greenfield) =>
  testApp.send('GET', `${address(hoa)}/lots/${lotKey}/route${from}`, { cookie });

/** Puts a version of the map in the database: both lots, a pool with a photo, a road and a plan. */
async function drawVersion(
  hoa: TestHoa,
  status: 'draft' | 'published',
  street = 'Acacia Street',
): Promise<{ versionId: number; poolKey: string; photoKey: string }> {
  const { hoaId } = hoa;
  const [poolKey, photoKey, planKey] = [randomUUID(), randomUUID(), randomUUID()];
  const versionId = await database.across(async (tx) => {
    const earlier = await tx
      .update(mapVersions)
      .set({ status: 'superseded' })
      .where(eq(mapVersions.status, 'published'))
      .returning({ id: mapVersions.id });
    const [version] = await tx
      .insert(mapVersions)
      .values({
        hoaId,
        status,
        ...(status === 'draft'
          ? {}
          : {
              number: earlier.length + 1,
              publishedByAccountId: ana.accountId,
              publishedAt: new Date(),
            }),
      })
      .returning({ id: mapVersions.id });
    const inVersion = { hoaId, versionId: version?.id ?? 0 };
    await tx.insert(mapLots).values(
      hoa.lotIds.map((lotId, index) => ({
        ...inVersion,
        lotId,
        lotName: `Lot ${String(index + 1)}`,
        street,
        shape: PIN,
      })),
    );
    await tx.insert(mapFiles).values([
      { hoaId, key: photoKey, kind: 'photo' },
      { hoaId, key: planKey, kind: 'plan' },
    ]);
    await tx.insert(mapPlaces).values({
      ...inVersion,
      key: poolKey,
      type: 'pool',
      name: 'Pool',
      openingHours: '8 AM to 9 PM',
      note: 'Shower first.',
      photoKey,
      shape: PIN,
    });
    await tx.insert(mapRoads).values({ ...inVersion, name: 'Narra Street', shape: ROAD });
    await tx
      .insert(planImages)
      .values({ ...inVersion, fileKey: planKey, corners: CORNERS, opacityPercent: 60 });
    return inVersion.versionId;
  });
  return { versionId, poolKey, photoKey };
}

describe('the published map', () => {
  it('gives a member the lots, places and roads, and which lot is theirs', async () => {
    const { poolKey } = await drawVersion(greenfield, 'published');

    const { status, body } = await view(maria.cookie);

    expect(status).toBe(200);
    // Exactly this and no more: no names, counts, bills or plan image.
    expect(body).toEqual({
      map: {
        version: 1,
        lots: [
          { key: expect.any(String), name: 'Lot 1', street: 'Acacia Street', shape: PIN },
          { key: expect.any(String), name: 'Lot 2', street: 'Acacia Street', shape: PIN },
        ],
        places: [
          {
            key: poolKey,
            type: 'pool',
            name: 'Pool',
            openingHours: '8 AM to 9 PM',
            note: 'Shower first.',
            hasPhoto: true,
            shape: PIN,
          },
        ],
        roads: [{ key: expect.any(String), name: 'Narra Street', shape: ROAD }],
      },
      homeKey: await keyOfLot(greenfield.lotIds[0]),
    });
  });

  it('gives a guard and an admin the same map, without a home', async () => {
    await drawVersion(greenfield, 'published');
    const guard = await signedInAs(database, testApp.auth, {
      name: 'Pedro Cruz',
      role: 'security',
      hoaId: greenfield.hoaId,
    });
    const { body } = await view(maria.cookie);

    for (const { cookie } of [guard, ana]) {
      expect((await view(cookie)).body).toEqual({ ...Object(body), homeKey: null });
    }
  });

  it('follows the lot of the person who asks', async () => {
    await drawVersion(greenfield, 'published');
    await view(maria.cookie);
    const [, second = 0] = greenfield.lotIds;
    await database.across((tx) =>
      tx
        .update(memberships)
        .set({ lotId: second })
        .where(eq(memberships.accountId, maria.accountId)),
    );

    expect((await view(maria.cookie)).body).toMatchObject({ homeKey: await keyOfLot(second) });
  });

  it('has nothing to show until a map is published, also when there is a draft', async () => {
    await drawVersion(greenfield, 'draft');

    expect(await view(maria.cookie)).toMatchObject({
      status: 200,
      body: { map: null, homeKey: null },
    });
  });

  it('reads each version once, and shows the next one as soon as it is published', async () => {
    const { versionId } = await drawVersion(greenfield, 'published');
    await view(maria.cookie);

    // A published version never changes. If it did, nobody would see it, because it is not read again.
    await database.across((tx) =>
      tx.update(mapLots).set({ street: 'Changed' }).where(eq(mapLots.versionId, versionId)),
    );
    expect((await view(maria.cookie)).body).toMatchObject({
      map: { version: 1, lots: [{ street: 'Acacia Street' }, { street: 'Acacia Street' }] },
    });

    await drawVersion(greenfield, 'published', 'Narra Street');
    expect((await view(maria.cookie)).body).toMatchObject({
      map: { version: 2, lots: [{ street: 'Narra Street' }, { street: 'Narra Street' }] },
    });
  });

  it('is compressed on its way to a phone', async () => {
    const [first] = greenfield.lotIds;
    const { versionId } = await drawVersion(greenfield, 'published');
    // Too small an answer is not worth it, so the map gets some more roads.
    await database.across((tx) =>
      tx
        .insert(mapRoads)
        .values(
          Array.from({ length: 20 }, () => ({ hoaId: greenfield.hoaId, versionId, shape: ROAD })),
        ),
    );

    const { headers, text } = await testApp.download(address(), maria.cookie);

    expect(headers.get('content-encoding')).toBe('gzip');
    expect(JSON.parse(text)).toMatchObject({ homeKey: await keyOfLot(first) });
  });

  it('shows the new name of a lot, and the last name of one that was removed', async () => {
    await drawVersion(greenfield, 'published');
    await view(maria.cookie);
    const [first = 0, second = 0] = greenfield.lotIds;
    await database.across(async (tx) => {
      await tx.update(lots).set({ name: 'Block 1, Lot 1' }).where(eq(lots.id, first));
      await tx.delete(lots).where(eq(lots.id, second));
    });

    expect((await view(maria.cookie)).body).toMatchObject({
      map: { lots: [{ name: 'Block 1, Lot 1' }, { name: 'Lot 2' }] },
    });
  });
});

describe('the photo of a place', () => {
  it('opens for the HOA’s own people', async () => {
    const { poolKey, photoKey } = await drawVersion(greenfield, 'published');

    expect(await photo(maria.cookie, poolKey)).toMatchObject({
      status: 200,
      body: { url: expect.stringContaining(photoKey) },
    });
  });

  it('is not there for a place without one, an unknown place, or one that is only on the draft', async () => {
    const { poolKey, versionId } = await drawVersion(greenfield, 'published');
    await database.across((tx) =>
      tx.update(mapPlaces).set({ photoKey: null }).where(eq(mapPlaces.versionId, versionId)),
    );
    const onDraft = await drawVersion(riverside, 'draft');
    const rico = await signedInAs(database, testApp.auth, {
      name: 'Rico Diaz',
      role: 'hoa_admin',
      hoaId: riverside.hoaId,
    });

    expect(await photo(maria.cookie, poolKey)).toMatchObject(NOT_FOUND);
    expect(await photo(maria.cookie, randomUUID())).toMatchObject(NOT_FOUND);
    expect(await photo(rico.cookie, onDraft.poolKey, riverside)).toMatchObject(NOT_FOUND);
  });
});

describe('the way to a lot', () => {
  const NORTH: PointShape = { type: 'Point', coordinates: [120.736, 15.205] };
  const FAR: PointShape = { type: 'Point', coordinates: [120.7355, 15.21] };
  let guard: { cookie: string };
  let lotKey: string;
  let versionId: number;

  /** Puts gates on the published map. */
  const addGates = (...gates: { name: string; shape: PointShape; isMainGate?: boolean }[]) =>
    database.across((tx) =>
      tx
        .insert(mapPlaces)
        .values(
          gates.map((gate) => ({
            hoaId: greenfield.hoaId,
            versionId,
            type: 'gate' as const,
            ...gate,
          })),
        )
        .returning({ key: mapPlaces.key }),
    );

  beforeEach(async () => {
    ({ versionId } = await drawVersion(greenfield, 'published'));
    lotKey = (await keyOfLot(greenfield.lotIds[0])) ?? '';
    guard = await signedInAs(database, testApp.auth, {
      name: 'Pedro Cruz',
      role: 'security',
      hoaId: greenfield.hoaId,
    });
  });

  it('goes from the main gate along the roads, for a guard and an admin', async () => {
    const [, main] = await addGates(
      { name: 'Back Gate', shape: PIN },
      { name: 'North Gate', shape: NORTH, isMainGate: true },
    );

    for (const { cookie } of [guard, ana]) {
      const { status, body } = await routeTo(cookie, lotKey);
      expect(status).toBe(200);
      // No names of residents, and nothing about dues.
      expect(body).toEqual({
        gate: { key: main?.key, name: 'North Gate' },
        kind: 'along_roads',
        line: { type: 'LineString', coordinates: [NORTH.coordinates, PIN.coordinates] },
      });
    }
  });

  it('starts at the gate that is given', async () => {
    const [north] = await addGates(
      { name: 'North Gate', shape: NORTH },
      { name: 'Main Gate', shape: PIN, isMainGate: true },
    );

    expect((await routeTo(guard.cookie, lotKey, `?from=${String(north?.key)}`)).body).toMatchObject(
      { gate: { name: 'North Gate' }, kind: 'along_roads' },
    );
  });

  it('starts at the first gate when none is the main one', async () => {
    await addGates({ name: 'South Gate', shape: NORTH }, { name: 'North Gate', shape: PIN });

    expect((await routeTo(guard.cookie, lotKey)).body).toMatchObject({
      gate: { name: 'South Gate' },
    });
  });

  it('is a straight line when no road leads there', async () => {
    await addGates({ name: 'Hill Gate', shape: FAR });

    expect((await routeTo(guard.cookie, lotKey)).body).toMatchObject({
      gate: { name: 'Hill Gate' },
      kind: 'straight',
      line: { type: 'LineString', coordinates: [FAR.coordinates, PIN.coordinates] },
    });
  });

  it('says so when the map has no gate', async () => {
    expect((await routeTo(guard.cookie, lotKey)).body).toEqual({
      gate: null,
      kind: 'no_gate',
      line: null,
    });
  });

  it('does not exist for a lot or a gate that is not on the HOA’s own map', async () => {
    await addGates({ name: 'North Gate', shape: NORTH });
    const { poolKey } = await drawVersion(riverside, 'draft');
    const theirs = (await keyOfLot(riverside.lotIds[0])) ?? '';

    expect(await routeTo(guard.cookie, theirs)).toMatchObject(NOT_FOUND);
    expect(await routeTo(guard.cookie, theirs, '', riverside)).toMatchObject(NOT_FOUND);
    expect(await routeTo(guard.cookie, randomUUID())).toMatchObject(NOT_FOUND);
    expect(await routeTo(guard.cookie, lotKey, `?from=${randomUUID()}`)).toMatchObject(NOT_FOUND);
    // A place that is not a gate, and one of another HOA.
    expect(await routeTo(guard.cookie, lotKey, `?from=${poolKey}`)).toMatchObject(NOT_FOUND);
  });

  it('is refused to a member', async () => {
    expect(await routeTo(maria.cookie, lotKey)).toMatchObject({
      status: 403,
      body: { code: 'not_allowed' },
    });
  });
});

describe('who does not get the map', () => {
  it('does not exist for another HOA’s people, whatever their role', async () => {
    const { poolKey } = await drawVersion(greenfield, 'published');
    const { hoaId } = riverside;
    const [lotId = 0] = riverside.lotIds;
    for (const person of [
      { name: 'Rico Diaz', role: 'hoa_admin' as const, hoaId },
      { name: 'Joy Santos', role: 'security' as const, hoaId },
      { name: 'Leo Reyes', role: 'hoa_member' as const, hoaId, lotId },
    ]) {
      const { cookie } = await signedInAs(database, testApp.auth, person);
      expect(await view(cookie)).toMatchObject(NOT_FOUND);
      expect(await photo(cookie, poolKey)).toMatchObject(NOT_FOUND);
      // Not even through the address of their own HOA.
      expect(await photo(cookie, poolKey, riverside)).toMatchObject(NOT_FOUND);
    }
  });

  it('does not exist for someone who waits, was removed, or has no HOA', async () => {
    const { poolKey } = await drawVersion(greenfield, 'published');
    const waiting = await requestedBy(database, testApp.auth, {
      name: 'Ben Santos',
      hoaId: greenfield.hoaId,
      lotId: greenfield.lotIds[1],
    });
    const support = await createAccount(testApp.auth, database.db, 'Sam Navarro');
    await database.db
      .update(accounts)
      .set({ isProductOwner: true })
      .where(eq(accounts.id, support.accountId));

    for (const { email } of [waiting, support]) {
      const cookie = await signInCookie(testApp.auth, email);
      expect(await view(cookie)).toMatchObject(NOT_FOUND);
      expect(await photo(cookie, poolKey)).toMatchObject(NOT_FOUND);
    }

    await database.across((tx) =>
      tx
        .update(memberships)
        .set({ status: 'removed' })
        .where(eq(memberships.accountId, maria.accountId)),
    );
    expect((await view(maria.cookie)).status).toBe(401);
    expect((await testApp.send('GET', address())).status).toBe(401);
  });
});

async function keyOfLot(lotId: number | undefined): Promise<string | undefined> {
  const [lot] = await database.across((tx) =>
    tx
      .select({ key: mapLots.key })
      .from(mapLots)
      .where(eq(mapLots.lotId, lotId ?? 0)),
  );
  return lot?.key;
}
