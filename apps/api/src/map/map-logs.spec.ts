import { randomBytes, randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { createAccount, signInCookie } from '../../test/accounts.js';
import { FakeVisitorAccess } from '../../test/fake-visitor-access.js';
import { formOf } from '../../test/forms.js';
import { createHoa, signedInAs, type TestHoa } from '../../test/hoas.js';
import { startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { accounts } from '../auth/auth.schema.js';
import { mapEditLocks } from './map.schema.js';

const PEOPLE = {
  admin: 'Ana Cruz',
  otherAdmin: 'Ben Santos',
  owner: 'Maria Lim',
  guard: 'Pedro Reyes',
  support: 'Sam Navarro',
  stranger: 'Tess Garcia',
};
const LOT = { type: 'Point', coordinates: [120.736, 15.2051] };
const GATE = { type: 'Point', coordinates: [120.735, 15.205] };
const ROAD = { type: 'LineString', coordinates: [GATE.coordinates, [120.737, 15.205]] };

const database = openTestDatabase();
const visitorAccess = new FakeVisitorAccess();
let testApp: TestApp;
let greenfield: TestHoa;

beforeAll(async () => {
  testApp = await startTestApp({ visitorAccess });
});

beforeEach(async () => {
  await database.reset();
  greenfield = await createHoa(database, 'Greenfield Village', ['Acacia Lot 1', 'Acacia Lot 2']);
});

afterAll(async () => {
  await testApp.close();
  await database.close();
});

/** Something from the body of an answer, such as its revision. */
function read(body: unknown, field: string): string {
  if (body !== null && typeof body === 'object' && field in body) {
    return String(Object.entries(body).find(([name]) => name === field)?.[1]);
  }
  throw new Error(`No ${field} in ${JSON.stringify(body)}`);
}

it('nothing done with a map writes a name, an email address or a visitor’s token to the log', async () => {
  const { hoaId, lotIds } = greenfield;
  const [lotId = 0] = lotIds;
  const riverside = await createHoa(database, 'Riverside Homes', ['Lot 1']);
  const join = (name: string, role: 'hoa_admin' | 'security') =>
    signedInAs(database, testApp.auth, { name, role, hoaId });
  const ana = await join(PEOPLE.admin, 'hoa_admin');
  const ben = await join(PEOPLE.otherAdmin, 'hoa_admin');
  const pedro = await join(PEOPLE.guard, 'security');
  const maria = await signedInAs(database, testApp.auth, {
    name: PEOPLE.owner,
    role: 'hoa_member',
    hoaId,
    lotId,
  });
  const tess = await signedInAs(database, testApp.auth, {
    name: PEOPLE.stranger,
    role: 'hoa_admin',
    hoaId: riverside.hoaId,
  });
  const support = await createAccount(testApp.auth, database.db, PEOPLE.support);
  await database.db
    .update(accounts)
    .set({ isProductOwner: true })
    .where(eq(accounts.id, support.accountId));
  const sam = { cookie: await signInCookie(testApp.auth, support.email) };
  testApp.logged.length = 0;

  const send = async (
    who: { cookie: string },
    method: 'GET' | 'POST' | 'PATCH',
    path: string,
    body?: unknown,
  ) => testApp.send(method, `hoas/${String(hoaId)}/${path}`, { cookie: who.cookie, body });
  const lotKey = randomUUID();
  const gateKey = randomUUID();
  const save = (basedOn: string) => ({
    saveId: randomUUID(),
    basedOn,
    lots: [{ key: lotKey, lotId, street: 'Acacia Street', shape: LOT }],
    places: [
      {
        key: gateKey,
        type: 'gate',
        name: 'North Gate',
        openingHours: null,
        note: null,
        isMainGate: true,
        photoKey: null,
        shape: GATE,
      },
    ],
    roads: [{ key: randomUUID(), name: 'Acacia Street', shape: ROAD }],
    removed: [],
  });

  // Editing: a save, one that comes too late, a file that is no picture, and someone who may not.
  const opened = await send(ana, 'POST', 'map-editor');
  const saved = await send(ana, 'PATCH', 'map-editor', save(read(opened.body, 'revision')));
  expect(saved.status).toBe(200);
  expect((await send(ana, 'PATCH', 'map-editor', save(randomUUID()))).status).toBe(409);
  const notAPicture = formOf(
    {},
    { content: Buffer.from('no picture'), name: `${PEOPLE.owner}.png`, field: 'plan' },
  );
  expect((await send(ana, 'POST', 'map-editor/plans', notAPicture)).status).toBe(400);
  expect((await send(maria, 'POST', 'map-editor')).status).toBe(403);
  expect((await send(tess, 'POST', 'map-editor')).status).toBe(404);

  // Publishing, taking over from someone who is idle, and an edit by support.
  const published = await send(ana, 'POST', 'map-editor/publish', {
    basedOn: read(saved.body, 'revision'),
    isFarConfirmed: false,
  });
  expect(published.status).toBe(200);
  await send(ana, 'POST', 'map-editor');
  for (const next of [ben, sam]) {
    await database.across((tx) =>
      tx.update(mapEditLocks).set({ lastActiveAt: sql`now() - interval '1 hour'` }),
    );
    const { body } = await send(next, 'POST', 'map-editor');
    expect((await send(next, 'PATCH', 'map-editor', save(read(body, 'revision')))).status).toBe(
      200,
    );
  }

  // Looking: the map, the dues with who lives where, a route, and those who may not.
  expect((await send(maria, 'GET', 'map')).status).toBe(200);
  const panel = await send(ana, 'GET', `map/dues/lots/${String(lotId)}`);
  expect(JSON.stringify(panel.body)).toContain(PEOPLE.owner);
  expect((await send(ana, 'GET', 'map/dues')).status).toBe(200);
  expect((await send(pedro, 'GET', `map/lots/${lotKey}/route`)).status).toBe(200);
  expect((await send(maria, 'GET', `map/lots/${lotKey}/route`)).status).toBe(403);
  expect((await send(tess, 'GET', 'map')).status).toBe(404);

  // A visitor with a link that works, and one with a link that does not.
  const tokens = [randomBytes(16).toString('base64url'), randomBytes(16).toString('base64url')];
  const [good = '', bad = ''] = tokens;
  visitorAccess.passes.set(good, {
    hoaId,
    lotId,
    gateNames: ['North Gate'],
    expiresAt: new Date(Date.now() + 60_000),
  });
  const visit = (token: string) => testApp.send('POST', 'visitor-map', { body: { token } });
  expect((await visit(good)).status).toBe(200);
  expect((await visit(bad)).status).toBe(404);

  const log = testApp.logged.join('\n');
  // The log is really on: it says that people were refused, by the ids of their accounts.
  expect(log).toContain('access_refused');
  const emails = await database.db.select({ email: accounts.email }).from(accounts);
  const secrets = [
    ...Object.values(PEOPLE).flatMap((name) => [name, ...name.split(' ')]),
    ...emails.map(({ email }) => email),
    ...tokens,
    'Acacia',
    '@',
  ];
  expect(secrets.filter((secret) => log.toLowerCase().includes(secret.toLowerCase()))).toEqual([]);
});
