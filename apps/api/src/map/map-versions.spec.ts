import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAccount, signInCookie } from '../../test/accounts.js';
import { createHoa, signedInAs, type TestHoa } from '../../test/hoas.js';
import { type Answer, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { accounts, auditEntries, lots } from '../auth/auth.schema.js';
import type { PolygonShape, Position } from './geometry.js';
import { mapEditLocks, mapLots, mapVersions } from './map.schema.js';

const database = openTestDatabase();
let testApp: TestApp;

/** About 10 by 20 metres, this many lots east of the first one. */
const lotAt = (east: number): PolygonShape => {
  const [west, side] = [120.735 + east * 0.0001, 0.0001];
  const ring: Position[] = [
    [west, 15.2052],
    [west + side, 15.2052],
    [west + side, 15.205],
    [west, 15.205],
    [west, 15.2052],
  ].map(([longitude = 0, latitude = 0]) => [Number(longitude.toFixed(7)), latitude]);
  return { type: 'Polygon', coordinates: [ring] };
};
const BOW_TIE: PolygonShape = {
  type: 'Polygon',
  coordinates: [
    [
      [120.736, 15.206],
      [120.7361, 15.2058],
      [120.7361, 15.206],
      [120.736, 15.2058],
      [120.736, 15.206],
    ],
  ],
};
const pinAt = (longitude: number, latitude: number) => ({
  type: 'Point',
  coordinates: [longitude, latitude],
});
const place = (more: object = {}) => ({
  key: randomUUID(),
  type: 'gate',
  name: 'North Gate',
  openingHours: null,
  note: null,
  isMainGate: false,
  photoKey: null,
  shape: pinAt(120.735, 15.2049),
  ...more,
});
const lotShape = (lotId: number | null, shape: object) => ({
  key: randomUUID(),
  lotId,
  street: null,
  shape,
});

interface Person {
  readonly accountId: number;
  readonly cookie: string;
}
let greenfield: TestHoa;
let riverside: TestHoa;
let ana: Person;
let ben: Person;
let sam: Person;

beforeAll(async () => {
  testApp = await startTestApp();
});

beforeEach(async () => {
  await database.reset();
  greenfield = await createHoa(database, 'Greenfield Village', ['Lot 1', 'Lot 2', 'Lot 3']);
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

const editor = (path = '', hoa = greenfield) => `hoas/${String(hoa.hoaId)}/map-editor${path}`;
const send = (who: Person, method: 'GET' | 'POST' | 'PATCH', path: string, body?: object) =>
  testApp.send(method, editor(path), {
    cookie: who.cookie,
    ...(body === undefined ? {} : { body }),
  });

function revisionOf({ body }: Answer): string {
  if (body !== null && typeof body === 'object' && 'revision' in body) {
    return String(body.revision);
  }
  throw new Error(`No revision in the answer: ${JSON.stringify(body)}`);
}

/** Opens the editor and puts this on the draft. Gives back the revision to publish. */
async function draw(who: Person, changes: object): Promise<string> {
  const saved = await send(who, 'PATCH', '', {
    saveId: randomUUID(),
    basedOn: revisionOf(await send(who, 'POST', '')),
    lots: [],
    places: [],
    roads: [],
    removed: [],
    ...changes,
  });
  return revisionOf(saved);
}
const publish = (who: Person, basedOn: string, isFarConfirmed = false) =>
  send(who, 'POST', '/publish', { basedOn, isFarConfirmed });
const restore = (who: Person, number: number, basedOn: string) =>
  send(who, 'POST', `/versions/${String(number)}/restore`, { basedOn });

/** The lots of each version, by its number. The draft is version 0. */
const drawnLots = () =>
  database.across(async (tx) => {
    const rows = await tx
      .select({
        number: mapVersions.number,
        status: mapVersions.status,
        lotName: mapLots.lotName,
      })
      .from(mapVersions)
      .leftJoin(mapLots, eq(mapLots.versionId, mapVersions.id))
      .orderBy(mapVersions.number, mapLots.id);
    return rows.map(({ number, status, lotName }) => `${String(number ?? 0)} ${status} ${lotName}`);
  });
const auditTrail = () =>
  database.across((tx) =>
    tx
      .select({
        action: auditEntries.action,
        actor: auditEntries.actorAccountId,
        details: auditEntries.details,
      })
      .from(auditEntries)
      .orderBy(auditEntries.id),
  );

describe('checks before publishing', () => {
  it('finds lots that lie over each other, but not neighbours that touch', async () => {
    const [first = 0, second = 0, third = 0] = greenfield.lotIds;
    const [one, over, beside] = [
      lotShape(first, lotAt(0)),
      lotShape(second, lotAt(0.5)),
      lotShape(third, lotAt(1.5)),
    ];
    const revision = await draw(ana, { lots: [one, over, beside] });

    const problems = [{ kind: 'lots_overlap', key: one.key, otherKey: over.key }];
    expect((await send(ana, 'GET', '/problems')).body).toEqual({ problems, farAway: [] });
    expect((await publish(ana, revision)).body).toEqual({ published: null, problems, farAway: [] });
    expect(await drawnLots()).toEqual(['0 draft Lot 1', '0 draft Lot 2', '0 draft Lot 3']);
  });

  it('lets lots lie over each other by a hair', async () => {
    const [first = 0, second = 0] = greenfield.lotIds;
    const revision = await draw(ana, {
      lots: [lotShape(first, lotAt(0)), lotShape(second, lotAt(0.998))],
    });
    expect((await publish(ana, revision)).body).toEqual({ published: 1 });
  });

  it('finds a shape that crosses itself, also when it lies over another lot', async () => {
    const [first = 0, second = 0] = greenfield.lotIds;
    const [crossed, under] = [lotShape(first, BOW_TIE), lotShape(second, BOW_TIE)];
    const revision = await draw(ana, { lots: [crossed, under] });

    expect((await publish(ana, revision)).body).toMatchObject({
      published: null,
      problems: [
        { kind: 'lot_crosses_itself', key: crossed.key },
        { kind: 'lot_crosses_itself', key: under.key },
      ],
    });
  });

  it('finds a shape without a lot, and places with a bad name or note', async () => {
    const loose = lotShape(null, lotAt(0));
    const [nameless, long, wordy] = [
      place({ name: ' ' }),
      place({ name: 'a'.repeat(61) }),
      place({ name: 'a'.repeat(60), note: 'a'.repeat(301) }),
    ];
    const fine = place({ note: 'a'.repeat(300) });
    const revision = await draw(ana, { lots: [loose], places: [nameless, long, wordy, fine] });

    expect((await publish(ana, revision)).body).toEqual({
      published: null,
      problems: [
        { kind: 'lot_not_linked', key: loose.key },
        { kind: 'place_name', key: nameless.key },
        { kind: 'place_name', key: long.key },
        { kind: 'place_note', key: wordy.key },
      ],
      farAway: [],
    });
  });

  it('warns about a pin far from the rest, and publishes once that is confirmed', async () => {
    const [first = 0, second = 0, third = 0] = greenfield.lotIds;
    const astray = lotShape(third, pinAt(121.2, 15.2));
    const revision = await draw(ana, {
      lots: [lotShape(first, lotAt(0)), lotShape(second, lotAt(1)), astray],
    });

    expect((await publish(ana, revision)).body).toEqual({
      published: null,
      problems: [],
      farAway: [astray.key],
    });
    expect((await publish(ana, revision, true)).body).toEqual({ published: 1 });
  });
});

describe('publishing', () => {
  it('replaces the map members see, keeps the old one, records it and lets go of the lock', async () => {
    const [first = 0, second = 0] = greenfield.lotIds;
    await publish(ana, await draw(ana, { lots: [lotShape(first, lotAt(0))] }));
    const revision = await draw(ana, { lots: [lotShape(second, lotAt(1))] });

    expect(await publish(ana, revision)).toMatchObject({ status: 200, body: { published: 2 } });
    // The answer may get lost on the way. Asking again changes nothing.
    expect((await publish(ana, revision)).body).toEqual({ published: 2 });

    expect(await drawnLots()).toEqual([
      '1 superseded Lot 1',
      '2 published Lot 1',
      '2 published Lot 2',
    ]);
    expect(await auditTrail()).toEqual([
      { action: 'map_published', actor: ana.accountId, details: { version: 1 } },
      { action: 'map_published', actor: ana.accountId, details: { version: 2 } },
    ]);
    expect(await database.across((tx) => tx.$count(mapEditLocks))).toBe(0);
    // The next draft starts from it, for whoever is next.
    expect((await send(ben, 'POST', '')).body).toMatchObject({
      editor: { name: 'Ben Santos', isYou: true },
      shapes: {
        lots: expect.arrayContaining([
          expect.objectContaining({ lotName: 'Lot 1' }),
          expect.objectContaining({ lotName: 'Lot 2' }),
        ]),
      },
    });
  });

  it('leaves everything as it was when the database fails halfway', async () => {
    const [first = 0, second = 0] = greenfield.lotIds;
    await publish(ana, await draw(ana, { lots: [lotShape(first, lotAt(0))] }));
    const revision = await draw(ana, { lots: [lotShape(second, lotAt(1))] });
    const before = await drawnLots();
    await database.db.execute(
      sql`ALTER TABLE audit_entries ADD CONSTRAINT fails CHECK (action <> 'map_published') NOT VALID`,
    );
    try {
      expect((await publish(ana, revision)).status).toBe(500);
    } finally {
      await database.db.execute(sql`ALTER TABLE audit_entries DROP CONSTRAINT fails`);
    }

    expect(await drawnLots()).toEqual(before);
    expect((await publish(ana, revision)).body).toEqual({ published: 2 });
  });

  it('leaves out a shape whose lot was taken off the lot list', async () => {
    const [first = 0, second = 0] = greenfield.lotIds;
    const revision = await draw(ana, {
      // It lies over the other one, which does not matter any more.
      lots: [lotShape(first, lotAt(0)), lotShape(second, lotAt(0.5))],
    });
    await database.across((tx) => tx.delete(lots).where(eq(lots.id, second)));

    expect((await publish(ana, revision)).body).toEqual({ published: 1 });
    expect(await drawnLots()).toEqual(['1 published Lot 1']);
  });

  it('refuses a tab that did not see the latest save, and someone who is not the editor', async () => {
    const [first = 0] = greenfield.lotIds;
    const old = revisionOf(await send(ana, 'POST', ''));
    const revision = await draw(ana, { lots: [lotShape(first, lotAt(0))] });

    expect(await publish(ana, old)).toMatchObject({ status: 409, body: { code: 'draft_changed' } });
    expect(await publish(ben, revision)).toMatchObject({
      status: 409,
      body: { code: 'not_editing' },
    });
    expect(await drawnLots()).toEqual(['0 draft Lot 1']);
  });

  it('marks what a Product Owner publishes', async () => {
    const [first = 0] = greenfield.lotIds;
    await publish(sam, await draw(sam, { lots: [lotShape(first, lotAt(0))] }));

    expect((await send(ana, 'GET', '/versions')).body).toMatchObject({
      items: [{ number: 1, editedBySupport: true, isCurrent: true }],
    });
    expect(await auditTrail()).toMatchObject([
      { action: 'map_edited_by_support', actor: sam.accountId },
      { action: 'map_published', actor: sam.accountId, details: { version: 1 } },
    ]);
  });
});

/** Version 1 has Lot 1, and version 2 has Lot 1 and Lot 2. */
async function publishTwice(): Promise<void> {
  const [first = 0, second = 0] = greenfield.lotIds;
  await publish(ana, await draw(ana, { lots: [lotShape(first, lotAt(0))] }));
  await publish(ben, await draw(ben, { lots: [lotShape(second, lotAt(1))] }));
}

describe('earlier versions', () => {
  it('lists them, newest first, with who published each', async () => {
    await publishTwice();
    await send(ana, 'POST', '');

    expect((await send(ana, 'GET', '/versions')).body).toEqual({
      items: [
        {
          number: 2,
          publishedAt: expect.any(String),
          publishedBy: 'Ben Santos',
          editedBySupport: false,
          isCurrent: true,
        },
        {
          number: 1,
          publishedAt: expect.any(String),
          publishedBy: 'Ana Cruz',
          editedBySupport: false,
          isCurrent: false,
        },
      ],
      total: 2,
    });
    expect((await send(ana, 'GET', '/versions?page=2&pageSize=1')).body).toMatchObject({
      items: [{ number: 1 }],
      total: 2,
    });
  });

  it('publishes one again as a new version, and the next draft starts from it', async () => {
    await publishTwice();
    const [, , third = 0] = greenfield.lotIds;
    const revision = await draw(ana, { lots: [lotShape(third, lotAt(2))] });

    expect((await restore(ana, 1, revision)).body).toEqual({ published: 3 });
    expect((await restore(ana, 1, revision)).body).toEqual({ published: 3 });

    expect(await drawnLots()).toEqual([
      '1 superseded Lot 1',
      '2 superseded Lot 1',
      '2 superseded Lot 2',
      '3 published Lot 1',
    ]);
    expect((await auditTrail()).at(-1)).toEqual({
      action: 'map_restored',
      actor: ana.accountId,
      details: { version: 3, from: 1 },
    });
    expect((await send(ben, 'POST', '')).body).toMatchObject({
      editor: { isYou: true },
      shapes: { lots: [{ lotName: 'Lot 1' }] },
    });
  });

  it('leaves out a lot that was taken off the lot list since then', async () => {
    await publishTwice();
    const [first = 0] = greenfield.lotIds;
    await database.across((tx) => tx.delete(lots).where(eq(lots.id, first)));

    await restore(ana, 1, revisionOf(await send(ana, 'POST', '')));
    expect((await drawnLots()).at(-1)).toBe('3 published null');
  });

  it('refuses a version that is not there, the current one, and someone who is not the editor', async () => {
    await publishTwice();
    const revision = revisionOf(await send(ana, 'POST', ''));

    expect((await restore(ana, 7, revision)).status).toBe(404);
    expect((await restore(ana, 2, revision)).status).toBe(404);
    expect((await restore(ben, 1, revision)).body).toMatchObject({ code: 'not_editing' });
    expect((await restore(ana, 1, randomUUID())).body).toMatchObject({ code: 'draft_changed' });
    expect(await database.across((tx) => tx.$count(mapVersions))).toBe(3);
  });
});

describe('who can publish', () => {
  const requests = [
    ['GET', '/problems', undefined],
    ['GET', '/versions', undefined],
    ['POST', '/publish', { basedOn: randomUUID(), isFarConfirmed: true }],
    ['POST', '/versions/1/restore', { basedOn: randomUUID() }],
  ] as const;

  it.each(requests)('refuses members and Security: %s %s', async (method, path, body) => {
    const { hoaId, lotIds } = greenfield;
    const member = await signedInAs(database, testApp.auth, {
      name: 'Mia Ramos',
      role: 'hoa_member',
      hoaId,
      lotId: lotIds[0] ?? 0,
    });
    const guard = await signedInAs(database, testApp.auth, {
      name: 'Gil Torres',
      role: 'security',
      hoaId,
    });
    expect((await send(member, method, path, body)).status).toBe(403);
    expect((await send(guard, method, path, body)).status).toBe(403);
  });

  it.each(requests)('hides the map of another HOA: %s %s', async (method, path, body) => {
    const answer = await testApp.send(method, editor(path, riverside), {
      cookie: ana.cookie,
      ...(body === undefined ? {} : { body }),
    });
    expect(answer.status).toBe(404);
  });
});
