import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAccount, signInCookie } from '../../test/accounts.js';
import { createHoa, signedInAs, type TestHoa } from '../../test/hoas.js';
import { type Answer, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { accounts, areas, auditEntries, hoaAreas, lots } from '../auth/auth.schema.js';
import type { PolygonShape, Position, PositionsShape } from './geometry.js';
import {
  mapEditLocks,
  mapFiles,
  mapLots,
  mapPlaces,
  mapRoads,
  mapVersions,
  planImages,
} from './map.schema.js';

const database = openTestDatabase();
let testApp: TestApp;

const SQUARE: PolygonShape = {
  type: 'Polygon',
  coordinates: [
    [
      [120.735, 15.206],
      [120.736, 15.206],
      [120.736, 15.205],
      [120.735, 15.205],
      [120.735, 15.206],
    ],
  ],
};
const PIN = { type: 'Point', coordinates: [120.735, 15.205] satisfies Position } as const;
const LINE = {
  type: 'LineString',
  coordinates: [
    [120.735, 15.205],
    [120.736, 15.205],
  ],
} as const;
const GATE = {
  type: 'gate',
  name: 'North Gate',
  openingHours: null,
  note: null,
  isMainGate: true,
  photoKey: null,
  shape: PIN,
} as const;
const CORNERS: PositionsShape = {
  type: 'MultiPoint',
  coordinates: [
    [120.735, 15.206],
    [120.736, 15.206],
    [120.736, 15.205],
    [120.735, 15.205],
  ],
};

let greenfield: TestHoa;
let riverside: TestHoa;
let ana: { accountId: number; cookie: string };
let ben: { accountId: number; cookie: string };
let sam: { accountId: number; cookie: string };

beforeAll(async () => {
  testApp = await startTestApp();
});

beforeEach(async () => {
  await database.reset();
  greenfield = await createHoa(database, 'Greenfield Village', ['Lot 1', 'Lot 2', 'Lot 10']);
  riverside = await createHoa(database, 'Riverside Homes', ['Lot 1']);
  const { hoaId } = greenfield;
  ana = await signedInAs(database, testApp.auth, { name: 'Ana Cruz', role: 'hoa_admin', hoaId });
  ben = await signedInAs(database, testApp.auth, { name: 'Ben Santos', role: 'hoa_admin', hoaId });
  const support = await createAccount(testApp.auth, database.db, 'Sam Navarro');
  await database.db
    .update(accounts)
    .set({ isProductOwner: true })
    .where(eq(accounts.id, support.accountId));
  sam = { ...support, cookie: await signInCookie(testApp.auth, support.email) };
});

afterAll(async () => {
  await testApp.close();
  await database.close();
});

const editorOf = (hoa: TestHoa) => `hoas/${String(hoa.hoaId)}/map-editor`;
const open = (who: { cookie: string }, hoa = greenfield) =>
  testApp.send('POST', editorOf(hoa), { cookie: who.cookie });
const keepEditing = (who: { cookie: string }) =>
  testApp.send('PUT', editorOf(greenfield), { cookie: who.cookie });
const stopEditing = (who: { cookie: string }) =>
  testApp.send('DELETE', editorOf(greenfield), { cookie: who.cookie });

function revisionOf({ body }: Answer): string {
  if (body !== null && typeof body === 'object' && 'revision' in body) {
    return String(body.revision);
  }
  throw new Error(`No revision in the answer: ${JSON.stringify(body)}`);
}

const save = (
  who: { cookie: string },
  basedOn: string,
  changes: object,
  saveId: string = randomUUID(),
) =>
  testApp.send('PATCH', editorOf(greenfield), {
    cookie: who.cookie,
    body: { saveId, basedOn, lots: [], places: [], roads: [], removed: [], ...changes },
  });

const lotShape = (lotId: number | null, more: object = {}) => ({
  key: randomUUID(),
  lotId,
  street: null,
  shape: SQUARE,
  ...more,
});

/** Lets the editor sit idle this long. */
const waitMinutes = (minutes: number) =>
  database.across((tx) =>
    tx.update(mapEditLocks).set({ lastActiveAt: new Date(Date.now() - minutes * 60_000) }),
  );

const auditTrail = () =>
  database.across((tx) =>
    tx
      .select({
        action: auditEntries.action,
        actor: auditEntries.actorAccountId,
        hoaId: auditEntries.hoaId,
        target: auditEntries.targetId,
      })
      .from(auditEntries)
      .orderBy(auditEntries.id),
  );

describe('who can edit the map', () => {
  it('gives an admin the draft of their own HOA, with the lot list in order', async () => {
    const answer = await open(ana);

    expect(answer.status).toBe(200);
    expect(answer.body).toMatchObject({
      hoaName: 'Greenfield Village',
      editor: { name: 'Ana Cruz', isYou: true },
      publishedAt: null,
      shapes: { lots: [], places: [], roads: [] },
      lots: [{ name: 'Lot 1' }, { name: 'Lot 2' }, { name: 'Lot 10' }],
    });
  });

  it.each(['hoa_member', 'security'] as const)('refuses every request of a %s', async (role) => {
    const { hoaId, lotIds } = greenfield;
    const lotId = role === 'hoa_member' ? lotIds[0] : undefined;
    const person = await signedInAs(database, testApp.auth, {
      name: 'Juan Reyes',
      role,
      hoaId,
      ...(lotId === undefined ? {} : { lotId }),
    });
    const revision = revisionOf(await open(ana));
    await stopEditing(ana);

    const answers = await Promise.all([
      open(person),
      keepEditing(person),
      stopEditing(person),
      save(person, revision, { lots: [lotShape(null)] }),
    ]);

    expect(answers.map(({ status }) => status)).toEqual([403, 403, 403, 403]);
    expect(revisionOf(await open(ana))).toBe(revision);
  });

  it('answers as if the map of another HOA does not exist', async () => {
    const { cookie } = ana;
    const body = {
      saveId: randomUUID(),
      basedOn: revisionOf(await open(sam, riverside)),
      lots: [lotShape(null)],
      places: [],
      roads: [],
      removed: [],
    };
    const path = editorOf(riverside);

    const answers = [
      await testApp.send('POST', path, { cookie }),
      await testApp.send('PUT', path, { cookie }),
      await testApp.send('PATCH', path, { cookie, body }),
      await testApp.send('DELETE', path, { cookie }),
      await testApp.send('POST', 'hoas/999999/map-editor', { cookie }),
    ];

    expect(answers.map(({ status }) => status)).toEqual([404, 404, 404, 404, 404]);
    expect(await database.across((tx) => tx.$count(mapLots))).toBe(0);
  });

  it('lets a Product Owner edit any HOA, and records it once for each time they edit', async () => {
    const opened = await open(sam);
    expect(await auditTrail()).toEqual([]);

    const first = await save(sam, revisionOf(opened), { lots: [lotShape(null)] });
    const second = await save(sam, revisionOf(first), { lots: [lotShape(null)] });
    await stopEditing(sam);
    await open(sam);
    await save(sam, revisionOf(second), { lots: [lotShape(null)] });

    const entry = {
      action: 'map_edited_by_support',
      actor: sam.accountId,
      hoaId: greenfield.hoaId,
      target: greenfield.hoaId,
    };
    expect(await auditTrail()).toEqual([entry, entry]);
    const [draft] = await database.across((tx) =>
      tx.select({ editedBySupport: mapVersions.editedBySupport }).from(mapVersions),
    );
    expect(draft).toEqual({ editedBySupport: true });
  });

  it('does not find an HOA that is not there', async () => {
    const answer = await testApp.send('POST', 'hoas/999999/map-editor', { cookie: sam.cookie });
    expect(answer.status).toBe(404);
  });
});

describe('the draft', () => {
  it('starts as a copy of the published map, which stays as it is', async () => {
    const { hoaId, lotIds } = greenfield;
    const [lotId = 0] = lotIds;
    const [plan, photo] = [randomUUID(), randomUUID()];
    const owned = await database.across(async (tx) => {
      const [version] = await tx
        .insert(mapVersions)
        .values({
          hoaId,
          status: 'published',
          number: 1,
          publishedByAccountId: ana.accountId,
          publishedAt: new Date('2026-12-09T08:00:00Z'),
        })
        .returning({ versionId: mapVersions.id });
      const inVersion = { hoaId, versionId: version?.versionId ?? 0 };
      await tx
        .insert(mapLots)
        .values({ ...inVersion, lotId, lotName: 'Lot 1', street: 'Acacia Street', shape: SQUARE });
      await tx.insert(mapFiles).values([
        { hoaId, key: plan, kind: 'plan' },
        { hoaId, key: photo, kind: 'photo' },
      ]);
      await tx.insert(mapPlaces).values({ ...inVersion, ...GATE, photoKey: photo });
      await tx.insert(mapRoads).values({ ...inVersion, name: 'Acacia Street', shape: LINE });
      await tx.insert(planImages).values({
        ...inVersion,
        fileKey: plan,
        corners: CORNERS,
        opacityPercent: 60,
      });
      return inVersion;
    });

    const opened = await open(ana);

    expect(opened.body).toMatchObject({
      publishedAt: '2026-12-09T08:00:00.000Z',
      shapes: {
        lots: [{ lotId, lotName: 'Lot 1', street: 'Acacia Street', shape: SQUARE }],
        places: [{ ...GATE, photoKey: photo }],
        roads: [{ name: 'Acacia Street', shape: LINE }],
        plan: { fileKey: plan, corners: CORNERS, opacityPercent: 60 },
      },
    });
    const keys = await database.across((tx) => tx.select({ key: mapLots.key }).from(mapLots));
    await save(ana, revisionOf(opened), { removed: [keys[0]?.key] });
    const left = await database.across((tx) =>
      tx.select({ versionId: mapLots.versionId }).from(mapLots),
    );
    expect(left).toEqual([{ versionId: owned.versionId }]);
    expect(await database.across((tx) => tx.$count(planImages))).toBe(2);
  });

  it('keeps lots, pins, places and roads, and changes and removes them', async () => {
    const [first = 0, second = 0] = greenfield.lotIds;
    const traced = lotShape(first, { street: '  Acacia Street ' });
    const pinned = lotShape(second, { shape: PIN });
    const gate = { ...GATE, key: randomUUID(), openingHours: ' ', note: 'Open all day.' };
    const road = { key: randomUUID(), name: ' Acacia Street ', shape: LINE };
    const unnamed = { key: randomUUID(), name: ' ', shape: LINE };

    const saved = await save(ana, revisionOf(await open(ana)), {
      lots: [traced, pinned],
      places: [gate],
      roads: [road, unnamed],
    });
    expect(saved.status).toBe(200);
    expect((await open(ana)).body).toMatchObject({
      revision: revisionOf(saved),
      shapes: {
        lots: [
          { ...traced, lotName: 'Lot 1', street: 'Acacia Street' },
          { ...pinned, lotName: 'Lot 2' },
        ],
        places: [{ ...gate, openingHours: null }],
        roads: [
          { ...road, name: 'Acacia Street' },
          { ...unnamed, name: null },
        ],
      },
    });

    // The pin becomes a shape, and the place gets its name later.
    await save(ana, revisionOf(saved), {
      lots: [{ ...pinned, shape: SQUARE }],
      places: [{ ...gate, name: '' }],
      roads: [{ ...unnamed, name: 'Narra Street' }],
      removed: [traced.key, road.key],
    });
    expect((await open(ana)).body).toMatchObject({
      shapes: {
        lots: [{ key: pinned.key, lotName: 'Lot 2', shape: SQUARE }],
        places: [{ key: gate.key, name: '' }],
        roads: [{ key: unnamed.key, name: 'Narra Street' }],
      },
    });
  });

  it('refuses a lot of another HOA, and changes nothing', async () => {
    const revision = revisionOf(await open(ana));
    const [foreign = 0] = riverside.lotIds;

    const answer = await save(ana, revision, { lots: [lotShape(null), lotShape(foreign)] });

    expect(answer).toMatchObject({ status: 409, body: { code: 'lot_not_on_list' } });
    expect((await open(ana)).body).toMatchObject({ revision, shapes: { lots: [] } });
  });

  it('refuses a lot that is drawn already and names it, and lets two shapes trade lots', async () => {
    const [first = 0, second = 0] = greenfield.lotIds;
    const [one, two] = [lotShape(first), lotShape(second)];
    const saved = await save(ana, revisionOf(await open(ana)), { lots: [one, two] });

    const twice = [
      await save(ana, revisionOf(saved), { lots: [lotShape(first)] }),
      await save(ana, revisionOf(saved), {
        lots: [{ ...one, lotId: null }, { ...two, lotId: first }, lotShape(first)],
      }),
    ];
    for (const answer of twice) {
      expect(answer).toMatchObject({
        status: 409,
        body: { message: 'Lot 1 is already on the map. A lot can be drawn once.' },
      });
    }

    const traded = await save(ana, revisionOf(saved), {
      lots: [
        { ...one, lotId: second },
        { ...two, lotId: first },
      ],
    });
    expect(traded.status).toBe(200);
  });

  it('keeps the name of a lot that was taken off the lot list, until the shape gets another', async () => {
    const [first = 0, second = 0] = greenfield.lotIds;
    const shape = lotShape(first);
    const saved = await save(ana, revisionOf(await open(ana)), { lots: [shape] });
    await database.across((tx) => tx.delete(lots).where(eq(lots.id, first)));

    const moved = await save(ana, revisionOf(saved), {
      lots: [{ ...shape, lotId: null, shape: PIN }],
    });
    expect((await open(ana)).body).toMatchObject({
      shapes: { lots: [{ lotId: null, lotName: 'Lot 1', shape: PIN }] },
    });

    const linked = await save(ana, revisionOf(moved), { lots: [{ ...shape, lotId: second }] });
    await save(ana, revisionOf(linked), { lots: [{ ...shape, lotId: null }] });
    expect((await open(ana)).body).toMatchObject({
      shapes: { lots: [{ lotId: null, lotName: null }] },
    });
  });

  it('has one main gate, the one marked last', async () => {
    const [north, south] = [
      { ...GATE, key: randomUUID() },
      { ...GATE, key: randomUUID(), name: 'South Gate' },
    ];
    const saved = await save(ana, revisionOf(await open(ana)), { places: [north] });
    await save(ana, revisionOf(saved), { places: [south] });

    expect((await open(ana)).body).toMatchObject({
      shapes: {
        places: [
          { name: 'North Gate', isMainGate: false },
          { name: 'South Gate', isMainGate: true },
        ],
      },
    });
  });

  it.each([
    [
      'an outline that does not close',
      {
        lots: [
          lotShape(null, {
            shape: { type: 'Polygon', coordinates: [SQUARE.coordinates[0]?.slice(0, 4)] },
          }),
        ],
      },
    ],
    [
      'a place outside the world',
      { lots: [lotShape(null, { shape: { type: 'Point', coordinates: [200, 95] } })] },
    ],
    [
      'a road of one point',
      {
        roads: [
          { key: randomUUID(), name: null, shape: { ...LINE, coordinates: [LINE.coordinates[0]] } },
        ],
      },
    ],
    [
      'a road name over 100 characters',
      { roads: [{ key: randomUUID(), name: 'a'.repeat(101), shape: LINE }] },
    ],
    [
      'a clubhouse as the main gate',
      { places: [{ ...GATE, key: randomUUID(), type: 'clubhouse' }] },
    ],
    [
      'two main gates',
      {
        places: [
          { ...GATE, key: randomUUID() },
          { ...GATE, key: randomUUID() },
        ],
      },
    ],
    ['a street name over 100 characters', { lots: [lotShape(null, { street: 'a'.repeat(101) })] }],
    ['an HOA in the request', { hoaId: 2 }],
  ])('refuses %s', async (_, changes) => {
    const revision = revisionOf(await open(ana));

    expect(await save(ana, revision, changes)).toMatchObject({
      status: 400,
      body: { code: 'invalid_input' },
    });
  });
});

const NAMES = ['Block 1, Lot 1', 'Lot 2', 'Block 1, Lot 2'];
const addLots = (who: { cookie: string }, body: object, hoa = greenfield) =>
  testApp.send('POST', `${editorOf(hoa)}/lots`, { cookie: who.cookie, body });
const listOf = async ({ hoaId }: TestHoa) =>
  (
    await database.across((tx) =>
      tx.select({ name: lots.name }).from(lots).where(eq(lots.hoaId, hoaId)),
    )
  ).map(({ name }) => name);

describe('the lots of a split block', () => {
  it('adds those that are not on the lot list, and gives all of them in the order asked', async () => {
    await open(ana);

    const first = await addLots(ana, { names: NAMES });
    const again = await addLots(ana, { names: NAMES });

    expect(first.status).toBe(200);
    expect(first.body).toMatchObject(NAMES.map((name) => ({ name })));
    expect(again.body).toEqual(first.body);
    // Once, though it was sent twice.
    const trail = await database.across((tx) =>
      tx
        .select({ actor: auditEntries.actorAccountId, details: auditEntries.details })
        .from(auditEntries)
        .where(eq(auditEntries.action, 'map_lots_added')),
    );
    expect(trail).toEqual([
      {
        actor: ana.accountId,
        details: { count: 2, first: 'Block 1, Lot 1', last: 'Block 1, Lot 2' },
      },
    ]);
    expect((await listOf(greenfield)).toSorted()).toEqual(
      ['Lot 1', 'Lot 2', 'Lot 10', 'Block 1, Lot 1', 'Block 1, Lot 2'].toSorted(),
    );
    expect(await listOf(riverside)).toEqual(['Lot 1']);
  });

  it('lets a Product Owner add them too', async () => {
    await open(sam);

    expect((await addLots(sam, { names: NAMES })).status).toBe(200);
  });

  it('needs the phase of new lots when there are more than one, and refuses one of another HOA', async () => {
    const phase = (name: string, { hoaId }: TestHoa) =>
      database.across(async (tx) => {
        const [area] = await tx
          .insert(areas)
          .values({ kind: 'village', name })
          .returning({ id: areas.id });
        const areaId = area?.id ?? 0;
        await tx.insert(hoaAreas).values({ hoaId, areaId });
        return areaId;
      });
    await phase('Greenfield North', greenfield);
    const south = await phase('Greenfield South', greenfield);
    const foreign = await phase('Riverside', riverside);
    await open(ana);

    const refused = { status: 400, body: { fields: [{ field: 'areaId' }] } };
    expect(await addLots(ana, { names: NAMES })).toMatchObject(refused);
    expect(await addLots(ana, { names: NAMES, areaId: foreign })).toMatchObject(refused);
    // Also when there is nothing to add.
    expect(await addLots(ana, { names: ['Lot 2'], areaId: foreign })).toMatchObject(refused);
    expect(await listOf(greenfield)).toHaveLength(3);

    expect((await addLots(ana, { names: NAMES, areaId: south })).status).toBe(200);
    const inSouth = await database.across((tx) =>
      tx.select({ name: lots.name }).from(lots).where(eq(lots.areaId, south)),
    );
    // Lot 2 was on the list already, so it stays where it was.
    expect(inSouth.map(({ name }) => name).toSorted()).toEqual([
      'Block 1, Lot 1',
      'Block 1, Lot 2',
    ]);
  });

  it('refuses someone who is not the editor, and does not find another HOA', async () => {
    await open(ben);

    expect(await addLots(ana, { names: NAMES })).toMatchObject({ status: 409 });
    expect(await addLots(ana, { names: NAMES }, riverside)).toMatchObject({ status: 404 });
    expect(await listOf(greenfield)).toHaveLength(3);
    expect(await listOf(riverside)).toHaveLength(1);
  });

  it.each([
    ['no lots', []],
    [
      'more lots than one split makes',
      Array.from({ length: 201 }, (_lot, n) => `Lot ${String(n)}`),
    ],
    ['a lot twice', ['Lot 7', 'Lot 7 ']],
    ['a lot with no name', [' ']],
    ['a name that is too long', ['x'.repeat(101)]],
  ])('refuses %s, and adds nothing', async (_what, names) => {
    await open(ana);

    expect((await addLots(ana, { names })).status).toBe(400);
    expect(await listOf(greenfield)).toHaveLength(3);
  });
});

describe('one editor at a time', () => {
  it('shows a second admin and a Product Owner who is editing, and refuses their saves', async () => {
    const revision = revisionOf(await open(ana));

    for (const other of [ben, sam]) {
      expect((await open(other)).body).toMatchObject({
        editor: { name: 'Ana Cruz', isYou: false },
        shapes: { lots: [] },
      });
      expect(await save(other, revision, { lots: [lotShape(null)] })).toMatchObject({
        status: 409,
        body: {
          code: 'not_editing',
          message: 'Ana Cruz is editing the map now, so your last changes were not saved.',
        },
      });
    }
    expect(revisionOf(await open(ana))).toBe(revision);
  });

  it('is free again when the editor leaves, and only the editor can leave', async () => {
    await open(ana);
    await stopEditing(ben);
    expect((await open(ben)).body).toMatchObject({ editor: { name: 'Ana Cruz' } });

    expect((await stopEditing(ana)).status).toBe(204);
    expect((await open(ben)).body).toMatchObject({ editor: { name: 'Ben Santos', isYou: true } });
    expect(await auditTrail()).toEqual([]);
  });

  it('gives the map to someone else after 15 idle minutes, records it, and refuses the old tab', async () => {
    const revision = revisionOf(await open(ana));
    await waitMinutes(14);
    expect((await open(ben)).body).toMatchObject({ editor: { isYou: false } });

    await waitMinutes(16);
    expect((await open(ben)).body).toMatchObject({ editor: { name: 'Ben Santos', isYou: true } });
    expect(await auditTrail()).toEqual([
      {
        action: 'map_editing_taken_over',
        actor: ben.accountId,
        hoaId: greenfield.hoaId,
        target: ana.accountId,
      },
    ]);

    const saved = await save(ben, revision, { lots: [lotShape(null)] });
    expect(await save(ana, revision, { lots: [lotShape(null)] })).toMatchObject({
      status: 409,
      body: { code: 'not_editing' },
    });
    expect((await keepEditing(ana)).body).toMatchObject({ editor: { isYou: false } });
    expect(revisionOf(await open(ben))).toBe(revisionOf(saved));
  });

  it('stays with an editor who says they are still at work, or who saves', async () => {
    const revision = revisionOf(await open(ana));
    await waitMinutes(14);
    expect((await keepEditing(ana)).body).toEqual({
      revision,
      editor: { name: 'Ana Cruz', isYou: true },
    });
    await waitMinutes(14);
    await save(ana, revision, { lots: [lotShape(null)] });
    await waitMinutes(14);
    expect((await open(ben)).body).toMatchObject({ editor: { isYou: false } });
  });

  it('makes one of two people the editor when both open it at the same moment', async () => {
    const answers = await Promise.all([open(ana), open(ben), open(sam)]);

    const editors = answers.map(({ body }) => body);
    expect(answers.map(({ status }) => status)).toEqual([200, 200, 200]);
    expect(JSON.stringify(editors).match(/"isYou":true/g)).toHaveLength(1);
    expect(await database.across((tx) => tx.$count(mapVersions))).toBe(1);
  });
});

describe('saving again', () => {
  it('changes nothing when the same save arrives twice', async () => {
    const revision = revisionOf(await open(ana));
    const saveId = randomUUID();
    const changes = { lots: [lotShape(null)] };

    const answers = [
      await save(ana, revision, changes, saveId),
      await save(ana, revision, changes, saveId),
    ];

    expect(answers.map(({ body }) => body)).toEqual([{ revision: saveId }, { revision: saveId }]);
    expect(await database.across((tx) => tx.$count(mapLots))).toBe(1);
  });

  it('refuses a tab of the same person that did not see the latest save', async () => {
    const revision = revisionOf(await open(ana));
    const saved = await save(ana, revision, { lots: [lotShape(null)] });

    expect(await save(ana, revision, { lots: [lotShape(null)] })).toMatchObject({
      status: 409,
      body: { code: 'draft_changed' },
    });
    expect(revisionOf(await open(ana))).toBe(revisionOf(saved));
  });

  it('has nothing to keep editing before the editor was opened', async () => {
    expect(await keepEditing(ana)).toMatchObject({ status: 409, body: { code: 'draft_changed' } });
    expect((await open(ben)).body).toMatchObject({ editor: { isYou: true } });
  });
});
