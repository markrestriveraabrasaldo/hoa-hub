import { randomBytes, randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FakeVisitorAccess } from '../../test/fake-visitor-access.js';
import { createHoa, signedInAs, type TestHoa } from '../../test/hoas.js';
import { startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { lots } from '../auth/auth.schema.js';
import { hashLinkToken } from '../auth/link-tokens.js';
import type { LineShape, PointShape, PositionsShape } from './geometry.js';
import {
  mapFiles,
  mapLots,
  mapPlaces,
  mapRoads,
  mapVersions,
  mapVisitorRequests,
  planImages,
} from './map.schema.js';

const HOUR = 60 * 60 * 1000;
const EXPIRED = {
  status: 404,
  body: { code: 'visitor_link_expired', message: 'This pass has ended.' },
};
const TOO_MANY = { status: 429, body: { code: 'too_many_visitor_requests' } };

const GATE: PointShape = { type: 'Point', coordinates: [120.735, 15.205] };
const OTHER_GATE: PointShape = { type: 'Point', coordinates: [120.739, 15.205] };
const HOME: PointShape = { type: 'Point', coordinates: [120.737, 15.205] };
const NEIGHBOUR: PointShape = { type: 'Point', coordinates: [120.738, 15.205] };
const ROAD: LineShape = {
  type: 'LineString',
  coordinates: [
    [120.735, 15.205],
    [120.739, 15.205],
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

const database = openTestDatabase();
const visitorAccess = new FakeVisitorAccess();
let testApp: TestApp;
let greenfield: TestHoa;
let gateKey: string;
let versionId: number;
let token: string;

const newToken = () => randomBytes(16).toString('base64url');
const open = (link: string, app = testApp) =>
  app.send('POST', 'visitor-map', { body: { token: link } });

/** A pass for the first lot, from the Village Gate, that is good for another hour. */
function pass(more: { gateNames?: string[]; hoaId?: number; expiresAt?: Date } = {}): string {
  const made = newToken();
  visitorAccess.passes.set(made, {
    hoaId: greenfield.hoaId,
    lotId: greenfield.lotIds[0] ?? 0,
    gateNames: ['Village Gate'],
    expiresAt: new Date(Date.now() + HOUR),
    ...more,
  });
  return made;
}

/** As if these were asked for a moment ago. */
const asked = (requests: { tokenHash?: string; networkHash?: string }, times: number) =>
  database.across((tx) =>
    tx.insert(mapVisitorRequests).values(
      Array.from({ length: times }, () => ({
        tokenHash: randomUUID(),
        networkHash: randomUUID(),
        ...requests,
      })),
    ),
  );

beforeAll(async () => {
  testApp = await startTestApp({ visitorAccess });
});

beforeEach(async () => {
  await database.reset();
  visitorAccess.passes.clear();
  testApp.logged.length = 0;
  greenfield = await createHoa(database, 'Greenfield Village', ['Lot 1', 'Lot 2']);
  const { hoaId } = greenfield;
  const { accountId } = await signedInAs(database, testApp.auth, {
    name: 'Ana Cruz',
    role: 'hoa_admin',
    hoaId,
  });
  gateKey = randomUUID();
  versionId = await database.across(async (tx) => {
    const [version] = await tx
      .insert(mapVersions)
      .values({
        hoaId,
        status: 'published',
        number: 1,
        publishedByAccountId: accountId,
        publishedAt: new Date(),
      })
      .returning({ id: mapVersions.id });
    const inVersion = { hoaId, versionId: version?.id ?? 0 };
    const [home, neighbour] = greenfield.lotIds;
    await tx.insert(mapLots).values([
      { ...inVersion, lotId: home, lotName: 'Lot 1', street: 'Acacia Street', shape: HOME },
      {
        ...inVersion,
        lotId: neighbour,
        lotName: 'Lot 2',
        street: 'Narra Street',
        shape: NEIGHBOUR,
      },
    ]);
    const planKey = randomUUID();
    await tx.insert(mapFiles).values({ hoaId, key: planKey, kind: 'plan' });
    await tx.insert(mapPlaces).values([
      { ...inVersion, type: 'gate', name: 'Main Gate', isMainGate: true, shape: OTHER_GATE },
      { ...inVersion, key: gateKey, type: 'gate', name: 'Village Gate', shape: GATE },
      { ...inVersion, type: 'pool', name: 'Pool', shape: NEIGHBOUR },
    ]);
    await tx.insert(mapRoads).values({ ...inVersion, shape: ROAD });
    await tx
      .insert(planImages)
      .values({ ...inVersion, fileKey: planKey, corners: CORNERS, opacityPercent: 60 });
    return inVersion.versionId;
  });
  token = pass();
});

afterAll(async () => {
  await testApp.close();
  await database.close();
});

describe('a visitor’s link', () => {
  it('shows the gate, the route and the lot, and nothing else of the HOA', async () => {
    const { status, body } = await open(token);

    expect(status).toBe(200);
    // Everything there is: no HOA, no street, no other lot, place or road, and no plan.
    expect(body).toEqual({
      map: {
        gate: { name: 'Village Gate', shape: GATE },
        lot: { name: 'Lot 1', shape: HOME },
        route: {
          kind: 'along_roads',
          line: { type: 'LineString', coordinates: [GATE.coordinates, HOME.coordinates] },
        },
      },
    });
  });

  it('shows the lot by its present name', async () => {
    await database.across((tx) =>
      tx
        .update(lots)
        .set({ name: 'Phase 1, Lot 1' })
        .where(eq(lots.id, greenfield.lotIds[0] ?? 0)),
    );

    expect((await open(token)).body).toMatchObject({ map: { lot: { name: 'Phase 1, Lot 1' } } });
  });

  it('finds the gate by its name, whatever the capitals and spaces', async () => {
    const link = pass({ gateNames: ['Back Gate', ' village  GATE '] });

    expect((await open(link)).body).toMatchObject({ map: { gate: { name: 'Village Gate' } } });
  });

  it('starts at the main gate of the map when more gates let the visitor in', async () => {
    const link = pass({ gateNames: ['Village Gate', 'Main Gate'] });

    expect((await open(link)).body).toMatchObject({ map: { gate: { name: 'Main Gate' } } });
  });

  it('sends nobody to another gate when the one of the pass is not on the map', async () => {
    expect((await open(pass({ gateNames: ['Back Gate'] }))).body).toEqual({
      map: {
        gate: null,
        lot: { name: 'Lot 1', shape: HOME },
        route: { kind: 'no_gate', line: null },
      },
    });
  });

  it('has no map to show when none is published, or the lot is not on it', async () => {
    await database.across((tx) => tx.delete(mapLots).where(eq(mapLots.shape, HOME)));
    await database.across((tx) =>
      tx.update(mapVersions).set({ revision: randomUUID() }).where(eq(mapVersions.id, versionId)),
    );
    expect(await open(token)).toMatchObject({ status: 200, body: { map: null } });

    await database.across((tx) => tx.update(mapVersions).set({ status: 'superseded' }));
    expect(await open(token)).toMatchObject({ status: 200, body: { map: null } });
  });

  it('never reaches a lot of another HOA', async () => {
    const riverside = await createHoa(database, 'Riverside Homes', ['Lot 1']);

    expect((await open(pass({ hoaId: riverside.hoaId }))).body).toEqual({ map: null });
  });

  it('has the same answer when it expired, was changed or was made up', async () => {
    const expired = await open(pass({ expiresAt: new Date(Date.now() - 1000) }));

    expect(expired).toMatchObject(EXPIRED);
    expect((await open(`${token}x`)).body).toEqual(expired.body);
    expect((await open('')).body).toEqual(expired.body);
  });

  it('opens nothing else: not the whole map, a place, a route or the plan', async () => {
    const map = `hoas/${String(greenfield.hoaId)}/map`;
    const headers = { cookie: `token=${token}` };

    for (const path of [
      map,
      `${map}?token=${token}`,
      `${map}/places/${gateKey}/photo`,
      `${map}/lots/${gateKey}/route`,
      `${map}/dues`,
      `${map}-editor/versions`,
      `${map}-editor/files/${gateKey}`,
    ]) {
      expect({ path, ...(await testApp.send('GET', path, headers)) }).toMatchObject({
        path,
        status: 401,
      });
    }
    // Asking for more in the request itself is refused as well.
    expect(
      await testApp.send('POST', 'visitor-map', { body: { token, lotId: greenfield.lotIds[1] } }),
    ).toMatchObject({ status: 400 });
  });

  it('is never written to the log, whether it works or not', async () => {
    const wrong = newToken();
    await open(token);
    await open(wrong);
    await asked({ tokenHash: hashLinkToken(token) }, 30);
    await open(token);

    const log = testApp.logged.join('\n');
    for (const secret of [token, wrong, hashLinkToken(token)]) {
      expect(log).not.toContain(secret);
    }
  });

  it('is kept as a hash only, and the visitor’s address too', async () => {
    await open(token);

    const [row] = await database.across((tx) => tx.select().from(mapVisitorRequests));
    expect(row?.tokenHash).toBe(hashLinkToken(token));
    expect(row?.networkHash).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('too many requests', () => {
  it('refuses the 31st in a minute from one network address, whatever the link', async () => {
    const answers = await Promise.all(Array.from({ length: 33 }, () => open(newToken())));

    expect(answers.filter(({ status }) => status === 404)).toHaveLength(30);
    expect(answers.filter(({ status }) => status === 429)).toHaveLength(3);
    expect(await open(token)).toMatchObject(TOO_MANY);
  });

  it('refuses the 31st in a minute for one link, wherever it comes from', async () => {
    await asked({ tokenHash: hashLinkToken(token) }, 29);
    expect(await open(token)).toMatchObject({ status: 200 });

    expect(await open(token)).toMatchObject(TOO_MANY);
    expect(await open(pass())).toMatchObject({ status: 200 });
  });

  it('lets them in again after a minute', async () => {
    await asked({ tokenHash: hashLinkToken(token) }, 30);
    expect(await open(token)).toMatchObject(TOO_MANY);
    await database.across((tx) =>
      tx.update(mapVisitorRequests).set({ createdAt: sql`now() - interval '61 seconds'` }),
    );

    expect(await open(token)).toMatchObject({ status: 200 });
    // What is older than a minute is not kept.
    expect(await database.across((tx) => tx.$count(mapVisitorRequests))).toBe(1);
  });
});
