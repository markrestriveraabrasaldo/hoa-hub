import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createHoa, signedInAs, type TestHoa } from '../../test/hoas.js';
import { startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { areas, hoaAreas, hoaFeatures, lots, memberships } from '../auth/auth.schema.js';
import type { PointShape } from '../map/geometry.js';
import { mapLots, mapPlaces, mapVersions } from '../map/map.schema.js';
import { gateCoverages, gates, passes } from './gate-pass.schema.js';

interface Person {
  readonly accountId: number;
  readonly cookie: string;
}

const HOUR = 60 * 60 * 1000;
const ENDED = {
  status: 404,
  body: { code: 'visitor_link_expired', message: 'This pass has ended.' },
};
const NORTH: PointShape = { type: 'Point', coordinates: [120.735, 15.205] };
const SOUTH: PointShape = { type: 'Point', coordinates: [120.739, 15.205] };
const HOME: PointShape = { type: 'Point', coordinates: [120.737, 15.205] };

const testDatabase = openTestDatabase();

/** This long from now, as a clock in Manila shows it. */
const inManila = (fromNow: number): string =>
  new Date(Date.now() + fromNow + 8 * HOUR).toISOString().slice(0, 16);
const change = (passId: number, values: Partial<typeof passes.$inferInsert>) =>
  testDatabase.across((tx) => tx.update(passes).set(values).where(eq(passes.id, passId)));

/** The passes spec, "Pass link". */
describe('the link of a pass', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let lot14: number;
  let juan: Person;
  let maria: Person;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    testApp.logged.length = 0;
    greenfield = await createHoa(testDatabase, 'Greenfield Village', ['Lot 14', 'Lot 15']);
    [lot14 = 0] = greenfield.lotIds;
    const { hoaId } = greenfield;
    juan = await signedInAs(testDatabase, testApp.auth, {
      name: 'Juan Cruz',
      role: 'hoa_member',
      hoaId,
      lotId: lot14,
    });
    maria = await signedInAs(testDatabase, testApp.auth, {
      name: 'Maria Lim',
      role: 'hoa_admin',
      hoaId,
    });
    await testDatabase.across(async (tx) => {
      // The South Gate covers the lot. The North Gate, the main one, does not.
      const [village] = await tx
        .insert(areas)
        .values({ kind: 'village', name: 'Greenfield' })
        .returning({ id: areas.id });
      const phases = await tx
        .insert(areas)
        .values(
          ['Phase 1', 'Phase 2'].map((name) => ({
            kind: 'phase' as const,
            name,
            parentId: village?.id ?? 0,
          })),
        )
        .returning({ id: areas.id });
      const [phase1 = 0, phase2 = 0] = phases.map(({ id }) => id);
      await tx.insert(hoaAreas).values({ hoaId, areaId: village?.id ?? 0 });
      await tx.update(lots).set({ areaId: phase2 }).where(eq(lots.id, lot14));
      const made = await tx
        .insert(gates)
        .values(
          ['North Gate', 'South Gate'].map((name) => ({ hoaId, kind: 'village' as const, name })),
        )
        .returning({ id: gates.id });
      const [north = 0, south = 0] = made.map(({ id }) => id);
      await tx.insert(gateCoverages).values([
        { hoaId, gateId: north, areaId: phase1 },
        { hoaId, gateId: south, areaId: phase2 },
      ]);
      const [version] = await tx
        .insert(mapVersions)
        .values({
          hoaId,
          status: 'published',
          number: 1,
          publishedByAccountId: maria.accountId,
          publishedAt: new Date(),
        })
        .returning({ id: mapVersions.id });
      const inVersion = { hoaId, versionId: version?.id ?? 0 };
      await tx
        .insert(mapLots)
        .values({ ...inVersion, lotId: lot14, lotName: 'Lot 14', shape: HOME });
      await tx.insert(mapPlaces).values([
        { ...inVersion, type: 'gate', name: 'North Gate', isMainGate: true, shape: NORTH },
        { ...inVersion, type: 'gate', name: 'South Gate', shape: SOUTH },
      ]);
    });
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  /** Makes a pass and reads its link, as the member's page does. */
  const newLink = async (more: object = {}): Promise<{ passId: number; token: string }> => {
    const { cookie } = juan;
    const made = await testApp.send('POST', `lots/${String(lot14)}/passes`, {
      cookie,
      body: {
        visitorName: 'Ana Cruz',
        type: 'guest',
        note: 'Birthday visit',
        plateNumber: 'NAB 5521',
        people: 3,
        multiDay: false,
        startsAt: inManila(HOUR),
        endsAt: inManila(7 * HOUR),
        ...more,
      },
    });
    const { id } = z.object({ id: z.number() }).parse(made.body);
    const { body } = await testApp.send('GET', `passes/${String(id)}`, { cookie });
    return { passId: id, token: z.object({ linkToken: z.string() }).parse(body).linkToken };
  };
  const open = (token: string) => testApp.send('POST', 'visitor-pass', { body: { token } });
  const openMap = (token: string) => testApp.send('POST', 'visitor-map', { body: { token } });

  it('shows the visitor their pass, with nothing about the people who live there', async () => {
    const { passId, token } = await newLink();
    const { body: own } = await testApp.send('GET', `passes/${String(passId)}`, {
      cookie: juan.cookie,
    });
    const { backupCode } = z.object({ backupCode: z.string() }).parse(own);

    const { status, body } = await open(token);
    expect(status).toBe(200);
    // Everything there is: no resident, no note, no plate number and no other lot.
    expect(body).toEqual({
      visitorName: 'Ana Cruz',
      type: 'guest',
      people: 3,
      workDays: null,
      workFrom: null,
      workTo: null,
      pausedAt: null,
      startsAt: expect.any(String),
      endsAt: expect.any(String),
      status: 'active',
      hoaName: 'Greenfield Village',
      lotName: 'Lot 14',
      timeZone: 'Asia/Manila',
      gates: ['South Gate'],
      backupCode,
    });
  });

  it('starts the map at the gate that lets them in, not at the main one', async () => {
    const { token } = await newLink();

    expect(await openMap(token)).toMatchObject({
      status: 200,
      body: { map: { gate: { name: 'South Gate' }, lot: { name: 'Lot 14' } } },
    });
  });

  const turnOff = (feature: string) =>
    testDatabase.across((tx) =>
      tx.insert(hoaFeatures).values({ hoaId: greenfield.hoaId, feature, isOn: false }),
    );

  // The hoa-features spec, "Visitor with a link from before".
  it('has ended while the HOA has gate passes off', async () => {
    const { token } = await newLink();
    await turnOff('gate_passes');
    expect(await open(token)).toMatchObject(ENDED);
    expect(await openMap(token)).toMatchObject(ENDED);
  });

  // The hoa-features spec, "Visitor without a map".
  it('works without a map while the HOA has it off', async () => {
    const { token } = await newLink();
    await turnOff('map');
    expect((await open(token)).body).toMatchObject({ status: 'active', gates: ['South Gate'] });
    expect(await openMap(token)).toMatchObject({ status: 200, body: { map: null } });
  });

  it('is for nobody but the person who made the pass', async () => {
    const { passId, token } = await newLink();
    expect(token).toMatch(/^[\w-]{22}$/);

    const { body } = await testApp.send('GET', `passes/${String(passId)}`, {
      cookie: maria.cookie,
    });
    expect(body).toMatchObject({ linkToken: null, backupCode: null });
  });

  it('says that an admin still has to approve it, without the code or the map', async () => {
    const { passId, token } = await newLink({ type: 'construction' });

    expect(await open(token)).toMatchObject({
      status: 200,
      body: { status: 'waiting_approval', backupCode: null },
    });
    expect(await openMap(token)).toMatchObject(ENDED);

    await testApp.send('POST', `passes/${String(passId)}/approve`, { cookie: maria.cookie });
    expect((await open(token)).body).toMatchObject({
      status: 'active',
      backupCode: expect.any(String),
    });
    expect((await openMap(token)).status).toBe(200);
  });

  it('has one answer for every link that does not work', async () => {
    const cancelled = await newLink();
    await testApp.send('POST', `passes/${String(cancelled.passId)}/cancel`, {
      cookie: juan.cookie,
    });
    const ended = await newLink();
    await change(ended.passId, {
      startsAt: new Date(Date.now() - 2 * HOUR),
      endsAt: new Date(Date.now() - 1000),
    });
    const rejected = await newLink({ type: 'construction' });
    await testApp.send('POST', `passes/${String(rejected.passId)}/reject`, {
      cookie: maria.cookie,
      body: { reason: 'No permit yet' },
    });
    const late = await newLink({ type: 'construction' });
    await change(late.passId, { startsAt: new Date(Date.now() - 1000) });
    const good = await newLink();

    const answers = [];
    for (const token of [
      cancelled.token,
      ended.token,
      rejected.token,
      late.token,
      `${good.token}x`,
      'made-up-token',
      '',
    ]) {
      answers.push(await open(token), await openMap(token));
    }
    for (const answer of answers) {
      expect(answer).toMatchObject(ENDED);
      expect(answer.body).toEqual(answers[0]?.body);
    }
  });

  it('stops working when the member who made it is removed', async () => {
    const { token } = await newLink();
    const [place] = await testDatabase.across((tx) =>
      tx
        .select({ id: memberships.id })
        .from(memberships)
        .where(eq(memberships.accountId, juan.accountId)),
    );
    await testApp.send('POST', `members/${String(place?.id)}/remove`, { cookie: maria.cookie });

    expect(await open(token)).toMatchObject(ENDED);
    expect(await openMap(token)).toMatchObject(ENDED);
  });

  it('counts the pass and the map together: 30 requests a minute', async () => {
    const { token } = await newLink();
    const answers = [];
    for (let times = 0; times < 15; times += 1) {
      answers.push(await open(token), await openMap(token));
    }

    expect(answers.every(({ status }) => status === 200)).toBe(true);
    expect(await open(token)).toMatchObject({
      status: 429,
      body: { code: 'too_many_visitor_requests' },
    });
  });

  it('stays out of the database and the log, as does the visitor', async () => {
    const { token } = await newLink();
    await open(token);
    await openMap(token);
    await open('made-up-token');

    const stored = await testDatabase.across((tx) =>
      tx.execute(sql`SELECT row_to_json(passes)::text AS row FROM passes`),
    );
    expect(JSON.stringify(stored.rows)).not.toContain(token);
    const log = testApp.logged.join('\n');
    expect(log).not.toContain(token);
    expect(log).not.toMatch(/made-up-token|Ana Cruz|Birthday|5521/);
  });
});
