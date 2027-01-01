import { randomUUID } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createHoa, signedInAs } from '../../test/hoas.js';
import { startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import {
  areas,
  auditEntries,
  estates,
  hoaAreas,
  hoaFeatures,
  lots,
  memberships,
} from '../auth/auth.schema.js';
import type { PointShape } from '../map/geometry.js';
import { mapLots, mapPlaces, mapRoads, mapVersions } from '../map/map.schema.js';
import {
  gateCoverages,
  gateEvents,
  type GateKind,
  gates,
  guardAssignments,
  idChecks,
  passes,
  visits,
  wrongScans,
} from './gate-pass.schema.js';
import { notifications } from '../notifications/notifications.schema.js';

type Person = Awaited<ReturnType<typeof signedInAs>>;
type Owner = { readonly hoaId: number } | { readonly estateId: number };

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const NORTH: PointShape = { type: 'Point', coordinates: [120.739, 15.205] };
const SOUTH: PointShape = { type: 'Point', coordinates: [120.735, 15.205] };
const HOME: PointShape = { type: 'Point', coordinates: [120.737, 15.205] };
const testDatabase = openTestDatabase();

/** This long from now, as a clock in Manila shows it. */
const inManila = (fromNow: number): string =>
  new Date(Date.now() + fromNow + 8 * HOUR).toISOString().slice(0, 16);
/** The day it is there, this long from now. */
const dayInManila = (fromNow = 0): string => inManila(fromNow).slice(0, 10);
const change = (passId: number, values: Partial<typeof passes.$inferInsert>) =>
  testDatabase.across((tx) => tx.update(passes).set(values).where(eq(passes.id, passId)));
function idOf(rows: readonly { readonly id: number }[]): number {
  const [row] = rows;
  if (row === undefined) {
    throw new Error('The database did not return the new row.');
  }
  return row.id;
}

/** As if this many minutes went by since each wrong code. */
const wait = (minutes: number) =>
  testDatabase.across((tx) =>
    tx
      .update(wrongScans)
      .set({ createdAt: sql`${wrongScans.createdAt} - make_interval(mins => ${minutes})` }),
  );
const saved = () => testDatabase.across((tx) => tx.select().from(notifications));
const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60 * 1000);

/** Everything there is about visitors who came in. */
const savedCheckIns = () =>
  testDatabase.across(async (tx) => ({
    visits: await tx.select().from(visits).orderBy(visits.id),
    events: await tx.select().from(gateEvents).orderBy(gateEvents.id),
    ids: await tx.select().from(idChecks).orderBy(idChecks.id),
  }));
const savedEvents = async () => (await savedCheckIns()).events;
const kinds = async () => (await savedEvents()).map(({ kind, gateName }) => [kind, gateName]);
const visitStatuses = async () => (await savedCheckIns()).visits.map(({ status }) => status);
const trail = () =>
  testDatabase.across((tx) =>
    tx.select().from(auditEntries).where(eq(auditEntries.action, 'pass_refused')),
  );

/**
 * The gate-check spec, "Scan a pass". Maple Grove is in Greenwoods Estate. Its
 * Lot 14 is in phase 6, which the South and the East Gate cover and the North
 * Gate does not.
 */
describe('scanning a pass', () => {
  let testApp: TestApp;
  let hoaId: number;
  let lot14: number;
  let juan: Person;
  let rico: Person;
  let nilo: Person;
  let north: number;
  let south: number;
  let east: number;
  let outer: number;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    const hoa = await createHoa(testDatabase, 'Maple Grove', ['Phase 6, Lot 14']);
    ({ hoaId } = hoa);
    [lot14 = 0] = hoa.lotIds;
    const place = await testDatabase.across(async (tx) => {
      const estateId = idOf(
        await tx.insert(estates).values({ name: 'Greenwoods Estate' }).returning(),
      );
      const village = idOf(
        await tx.insert(areas).values({ kind: 'village', name: 'Maple', estateId }).returning(),
      );
      const phase = async (name: string) =>
        idOf(await tx.insert(areas).values({ kind: 'phase', name, parentId: village }).returning());
      const phase5 = await phase('Phase 5');
      const phase6 = await phase('Phase 6');
      await tx.insert(hoaAreas).values({ hoaId, areaId: village });
      await tx.update(lots).set({ areaId: phase6 }).where(eq(lots.id, lot14));
      return { estateId, village, phase5, phase6 };
    });
    const { estateId } = place;
    juan = await signedInAs(testDatabase, testApp.auth, {
      name: 'Juan Cruz',
      role: 'hoa_member',
      hoaId,
      lotId: lot14,
    });
    rico = await signedInAs(testDatabase, testApp.auth, {
      name: 'Rico Santos',
      role: 'security',
      hoaId,
    });
    nilo = await signedInAs(testDatabase, testApp.auth, {
      name: 'Nilo Garcia',
      role: 'security',
      estateId,
    });
    north = await gate('North Gate', 'village', { hoaId }, place.phase5, rico);
    south = await gate('South Gate', 'village', { hoaId }, place.phase6, rico);
    east = await gate('East Gate', 'village', { hoaId }, place.phase6, rico);
    outer = await gate('East Outer Gate', 'outer', { estateId }, place.village, nilo);
    testApp.emails.comeBack();
    testApp.emails.sent.length = 0;
    testApp.logged.length = 0;
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  /** A gate that covers one area, where one guard works. */
  const gate = (name: string, kind: GateKind, owner: Owner, areaId: number, guard: Person) =>
    testDatabase.across(async (tx) => {
      const gateId = idOf(
        await tx
          .insert(gates)
          .values({ ...owner, kind, name })
          .returning(),
      );
      await tx.insert(gateCoverages).values({ ...owner, gateId, areaId });
      const [membership] = await tx
        .select({ id: memberships.id })
        .from(memberships)
        .where(eq(memberships.accountId, guard.accountId));
      await tx
        .insert(guardAssignments)
        .values({ ...owner, gateId, membershipId: membership?.id ?? 0 });
      return gateId;
    });

  /** Makes a pass and gives back its codes. It starts in an hour, unless it runs already. */
  const newPass = async (
    more: object = {},
    isRunning = true,
    { cookie, lotId }: { cookie: string; lotId: number } = { ...juan, lotId: lot14 },
  ) => {
    const made = await testApp.send('POST', `lots/${String(lotId)}/passes`, {
      cookie,
      body: {
        visitorName: 'Ana Cruz',
        type: 'guest',
        note: 'Birthday visit',
        people: 3,
        plateNumber: 'NAB 5521',
        multiDay: false,
        startsAt: inManila(HOUR),
        endsAt: inManila(7 * HOUR),
        ...more,
      },
    });
    const { id } = z.object({ id: z.number() }).parse(made.body);
    if (isRunning) {
      await change(id, { startsAt: new Date(Date.now() - HOUR) });
    }
    const { body } = await testApp.send('GET', `passes/${String(id)}`, { cookie });
    return z.object({ id: z.number(), linkToken: z.string(), backupCode: z.string() }).parse(body);
  };
  const emailsTo = () => testApp.emails.sent.map(({ to }) => to);
  const goOnDuty = async (guard: Person, gateId: number) => {
    const { cookie } = guard;
    expect((await testApp.send('PUT', 'gate-duty', { cookie, body: { gateId } })).status).toBe(204);
  };
  const scan = (code: string | null, { cookie }: Person = rico) =>
    testApp.send('POST', 'scans', { cookie, body: { code } });
  /** What the gate will write when a visitor comes in. */
  const checkIn = (
    passId: number,
    where: readonly { readonly gateId: number; readonly gateName: string }[],
    { status = 'in', day = dayInManila() }: { status?: 'in' | 'out'; day?: string } = {},
  ) =>
    testDatabase.across(async (tx) => {
      const visitId = idOf(
        await tx.insert(visits).values({ hoaId, passId, status, day }).returning(),
      );
      await tx.insert(gateEvents).values(
        where.map((at) => ({
          hoaId,
          passId,
          visitId,
          ...at,
          guardAccountId: rico.accountId,
          kind: 'check_in' as const,
        })),
      );
    });

  /** Publishes a map with a road from the South Gate, past the lot, to the North Gate, the main one. */
  const publishMap = (lotId: number | null = lot14) =>
    testDatabase.across(async (tx) => {
      const versionId = idOf(
        await tx
          .insert(mapVersions)
          .values({
            hoaId,
            status: 'published',
            number: 1,
            publishedByAccountId: rico.accountId,
            publishedAt: new Date(),
          })
          .returning(),
      );
      const inVersion = { hoaId, versionId };
      await tx
        .insert(mapLots)
        .values({ ...inVersion, lotId, lotName: 'Phase 6, Lot 14', shape: HOME });
      await tx.insert(mapPlaces).values([
        { ...inVersion, type: 'gate', name: 'North Gate', isMainGate: true, shape: NORTH },
        { ...inVersion, type: 'gate', name: 'South Gate', shape: SOUTH },
      ]);
      await tx.insert(mapRoads).values({
        ...inVersion,
        shape: { type: 'LineString', coordinates: [SOUTH.coordinates, NORTH.coordinates] },
      });
    });
  /** Lets a visitor in, and gives back the key of that. */
  const letIn = async (guard: Person = rico) => {
    const { linkToken } = await newPass({ people: 1 });
    const requestKey = randomUUID();
    const { body } = await testApp.send('POST', 'check-ins', {
      cookie: guard.cookie,
      body: { code: linkToken, idTypes: ['passport'], requestKey },
    });
    expect(body).toMatchObject({ result: 'valid', checkedInAt: expect.any(String) as unknown });
    return requestKey;
  };
  const way = (requestKey: string, { cookie }: Person = rico) =>
    testApp.send('GET', `check-ins/${requestKey}/way`, { cookie });

  const checkOut = (code: string, guard: Person = rico, requestKey: string = randomUUID()) =>
    testApp.send('POST', 'check-outs', { cookie: guard.cookie, body: { code, requestKey } });

  const refuse = (code: string, guard: Person = rico, more: object = {}) =>
    testApp.send('POST', 'refusals', {
      cookie: guard.cookie,
      body: { code, reason: 'name_mismatch', requestKey: randomUUID(), ...more },
    });

  it('shows what the guard needs, and nothing about the people who live there', async () => {
    await goOnDuty(rico, south);
    const { linkToken } = await newPass();

    // Everything there is in the answer.
    expect(await scan(linkToken)).toMatchObject({ status: 200 });
    expect((await scan(linkToken)).body).toEqual({
      result: 'valid',
      gate: 'South Gate',
      otherGates: [],
      inside: null,
      pass: {
        visitorName: 'Ana Cruz',
        type: 'guest',
        note: 'Birthday visit',
        people: 3,
        plateNumber: 'NAB5521',
        workDays: null,
        workFrom: null,
        workTo: null,
        startsAt: expect.any(String),
        endsAt: expect.any(String),
        hoaName: 'Maple Grove',
        lotName: 'Phase 6, Lot 14',
        timeZone: 'Asia/Manila',
      },
    });
  });

  it('gives the same answer for the backup code, also with spaces and small letters', async () => {
    await goOnDuty(rico, south);
    const { linkToken, backupCode } = await newPass();
    const { body } = await scan(linkToken);

    expect((await scan(backupCode)).body).toEqual(body);
    const typed = ` ${backupCode.slice(0, 4).toLowerCase()} ${backupCode.slice(4)} `;
    expect((await scan(typed)).body).toEqual(body);
  });

  // The hoa-features spec, "Gate of an estate".
  it('does not know a pass of an HOA that has them off, and counts no wrong code', async () => {
    await goOnDuty(nilo, outer);
    const { linkToken } = await newPass();
    expect((await scan(linkToken, nilo)).body).toMatchObject({ result: 'valid' });

    await testDatabase.across((tx) =>
      tx.insert(hoaFeatures).values({ hoaId, feature: 'gate_passes', isOn: false }),
    );
    expect((await scan(linkToken, nilo)).body).toMatchObject({ result: 'not_found', pass: null });
    expect(await testDatabase.across((tx) => tx.select().from(wrongScans))).toEqual([]);
  });

  it('names the right gates at a wrong one', async () => {
    await goOnDuty(rico, north);
    const { linkToken } = await newPass();

    expect((await scan(linkToken)).body).toMatchObject({
      result: 'wrong_gate',
      gate: 'North Gate',
      otherGates: ['East Gate', 'South Gate'],
      pass: { visitorName: 'Ana Cruz' },
    });
  });

  it('knows a pass before it starts, after it ended, and that was cancelled', async () => {
    await goOnDuty(rico, south);
    const early = await newPass({}, false);
    expect((await scan(early.linkToken)).body).toMatchObject({ result: 'not_yet_valid' });

    const ended = await newPass();
    await change(ended.id, { endsAt: new Date(Date.now() - 1000) });
    expect((await scan(ended.linkToken)).body).toMatchObject({ result: 'expired' });

    const cancelled = await newPass();
    await testApp.send('POST', `passes/${String(cancelled.id)}/cancel`, { cookie: juan.cookie });
    expect((await scan(cancelled.linkToken)).body).toMatchObject({ result: 'cancelled' });
    // It would not work at another gate, so that is not what the guard hears.
    await goOnDuty(rico, north);
    expect((await scan(cancelled.linkToken)).body).toMatchObject({
      result: 'cancelled',
      otherGates: [],
      inside: null,
    });
  });

  it('says not approved while a pass waits, after nobody approved it, and when it was refused', async () => {
    await goOnDuty(rico, south);
    const { id, linkToken } = await newPass({ type: 'construction' }, false);
    expect((await scan(linkToken)).body).toMatchObject({ result: 'not_approved' });

    await change(id, { startsAt: new Date(Date.now() - 1000) });
    expect((await scan(linkToken)).body).toMatchObject({ result: 'not_approved' });

    await change(id, { status: 'rejected', rejectionReason: 'No permit yet' });
    const { body } = await scan(linkToken);
    expect(body).toMatchObject({ result: 'not_approved' });
    // The reason is between the admin and the member.
    expect(JSON.stringify(body)).not.toContain('permit');
  });

  it('lets a visitor in at the outer gate and then at the village, once at each', async () => {
    await goOnDuty(rico, south);
    await goOnDuty(nilo, outer);
    const { id, linkToken } = await newPass();
    expect((await scan(linkToken, nilo)).body).toMatchObject({ result: 'valid' });

    await checkIn(id, [{ gateId: outer, gateName: 'East Outer Gate' }]);
    expect((await scan(linkToken, nilo)).body).toMatchObject({ result: 'already_used' });
    expect((await scan(linkToken)).body).toMatchObject({ result: 'valid' });
  });

  it('says where the visitor came in, at another gate of the same kind', async () => {
    const { id, linkToken } = await newPass();
    await checkIn(id, [{ gateId: east, gateName: 'East Gate' }]);

    await goOnDuty(rico, east);
    expect((await scan(linkToken)).body).toMatchObject({ result: 'already_used', otherGates: [] });
    await goOnDuty(rico, south);
    expect((await scan(linkToken)).body).toMatchObject({
      result: 'checked_in_elsewhere',
      otherGates: ['East Gate'],
    });
  });

  it('is used once the visitor has left, at every gate', async () => {
    await goOnDuty(rico, south);
    const { id, linkToken } = await newPass();
    await checkIn(id, [{ gateId: outer, gateName: 'East Outer Gate' }], { status: 'out' });

    expect((await scan(linkToken)).body).toMatchObject({ result: 'already_used' });
  });

  it('lets a multi-day visitor in again the next day, but not twice in one day', async () => {
    await goOnDuty(rico, south);
    const { id, linkToken } = await newPass({ multiDay: true, endsAt: inManila(3 * DAY) });
    const at = [{ gateId: south, gateName: 'South Gate' }];
    await checkIn(id, at, { status: 'out', day: dayInManila(-DAY) });
    expect((await scan(linkToken)).body).toMatchObject({ result: 'valid' });

    await checkIn(id, at);
    expect((await scan(linkToken)).body).toMatchObject({ result: 'already_used' });
  });

  it('shows nothing for a code that is of no pass', async () => {
    await goOnDuty(rico, south);
    const { linkToken } = await newPass();

    for (const code of ['K7Q2M9XD', 'made-up-token', `${linkToken}x`]) {
      expect(await scan(code)).toEqual(
        expect.objectContaining({
          status: 200,
          body: {
            result: 'not_found',
            gate: 'South Gate',
            otherGates: [],
            inside: null,
            pass: null,
          },
        }),
      );
    }
    expect((await scan('  ')).status).toBe(400);
  });

  describe('with a second HOA', () => {
    let aspenPass: Awaited<ReturnType<typeof newPass>>;
    let sam: Person;
    let aspenGate: number;
    let aspenVillage: number;

    beforeEach(async () => {
      const aspen = await createHoa(testDatabase, 'Aspen Court', ['Lot 9']);
      const [lotId = 0] = aspen.lotIds;
      aspenVillage = await testDatabase.across(async (tx) => {
        const villageId = idOf(
          await tx.insert(areas).values({ kind: 'village', name: 'Aspen' }).returning(),
        );
        await tx.insert(hoaAreas).values({ hoaId: aspen.hoaId, areaId: villageId });
        await tx.update(lots).set({ areaId: villageId }).where(eq(lots.id, lotId));
        return villageId;
      });
      const elena = await signedInAs(testDatabase, testApp.auth, {
        name: 'Elena Ramos',
        role: 'hoa_member',
        hoaId: aspen.hoaId,
        lotId,
      });
      sam = await signedInAs(testDatabase, testApp.auth, {
        name: 'Sam Reyes',
        role: 'security',
        hoaId: aspen.hoaId,
      });
      aspenGate = await gate('Aspen Gate', 'village', { hoaId: aspen.hoaId }, aspenVillage, sam);
      aspenPass = await newPass({ visitorName: 'Lito Diaz' }, true, { ...elena, lotId });
    });

    const notFound = { result: 'not_found', otherGates: [], inside: null, pass: null };

    it('tells a guard of one HOA nothing about a pass of another', async () => {
      await goOnDuty(sam, aspenGate);
      const { id, linkToken, backupCode } = await newPass();

      expect((await scan(linkToken, sam)).body).toEqual({ gate: 'Aspen Gate', ...notFound });
      expect((await scan(backupCode, sam)).body).toEqual({ gate: 'Aspen Gate', ...notFound });
      await change(id, { status: 'cancelled' });
      expect((await scan(linkToken, sam)).body).toEqual({ gate: 'Aspen Gate', ...notFound });
      expect((await scan(aspenPass.linkToken, sam)).body).toMatchObject({ result: 'valid' });
    });

    it('finds the passes of every HOA in the estate at its gate, and of no other HOA', async () => {
      await goOnDuty(nilo, outer);
      const { linkToken } = await newPass();
      expect((await scan(linkToken, nilo)).body).toMatchObject({ result: 'valid' });
      expect((await scan(aspenPass.linkToken, nilo)).body).toEqual({
        gate: 'East Outer Gate',
        ...notFound,
      });

      // Aspen joins the estate. The outer gate does not cover it yet.
      await testDatabase.across(async (tx) => {
        const [estate] = await tx.select().from(estates);
        await tx
          .update(areas)
          .set({ estateId: estate?.id ?? 0 })
          .where(eq(areas.id, aspenVillage));
      });
      expect((await scan(aspenPass.linkToken, nilo)).body).toMatchObject({
        result: 'wrong_gate',
        pass: { visitorName: 'Lito Diaz', hoaName: 'Aspen Court' },
      });
    });
  });

  it('is only for a guard on duty', async () => {
    const { linkToken } = await newPass();
    const notOnDuty = { status: 403, body: { code: 'not_on_duty' } };
    expect(await scan(linkToken)).toMatchObject(notOnDuty);
    expect((await scan(linkToken, juan)).status).toBe(403);
    expect((await testApp.send('POST', 'scans', { body: { code: linkToken } })).status).toBe(401);

    await goOnDuty(rico, south);
    expect((await scan(linkToken)).status).toBe(200);
    // An admin takes them off the gate.
    await testDatabase.across((tx) =>
      tx
        .delete(guardAssignments)
        .where(and(eq(guardAssignments.gateId, south), eq(guardAssignments.hoaId, hoaId))),
    );
    expect(await scan(linkToken)).toMatchObject(notOnDuty);
  });

  describe('checking in', () => {
    const THREE = ['drivers_license', 'national_id', 'other'];
    const send = (code: string, guard: Person = rico, more: object = {}) =>
      testApp.send('POST', 'check-ins', {
        cookie: guard.cookie,
        body: { code, idTypes: THREE, requestKey: randomUUID(), ...more },
      });
    const NOTHING = { visits: [], events: [], ids: [] };

    it('saves the gate, the time, the guard and the type of each ID, and then it is used', async () => {
      await goOnDuty(rico, south);
      const { id, linkToken, backupCode } = await newPass();
      const answer = await send(backupCode);

      expect(answer).toMatchObject({
        status: 200,
        body: {
          result: 'valid',
          gate: 'South Gate',
          checkedInAt: expect.any(String) as unknown,
          pass: { visitorName: 'Ana Cruz', lotName: 'Phase 6, Lot 14' },
        },
      });
      const { visits: made, events, ids } = await savedCheckIns();
      expect(made).toMatchObject([{ hoaId, passId: id, status: 'in', day: dayInManila() }]);
      expect(events).toMatchObject([
        {
          hoaId,
          visitId: made[0]?.id,
          gateId: south,
          gateName: 'South Gate',
          guardAccountId: rico.accountId,
          kind: 'check_in',
        },
      ]);
      expect(ids.map(({ idType }) => idType)).toEqual(THREE);
      // Only the type: there is no place for more.
      expect(Object.keys(ids[0] ?? {}).toSorted()).toEqual([
        'gateEventId',
        'hoaId',
        'id',
        'idType',
      ]);

      expect(await saved()).toMatchObject([
        { accountId: juan.accountId, news: { kind: 'checked_in', gateEventId: events[0]?.id } },
      ]);
      await expect.poll(emailsTo).toEqual([juan.email]);
      expect(testApp.emails.sent[0]?.subject).toBe('Your visitor checked in at South Gate');

      expect((await scan(linkToken)).body).toMatchObject({ result: 'already_used' });
      expect((await send(linkToken)).body).toMatchObject({
        result: 'already_used',
        checkedInAt: null,
      });
      expect((await savedCheckIns()).events).toHaveLength(1);
      // The member sees it on the pass.
      const pass = await testApp.send('GET', `passes/${String(id)}`, { cookie: juan.cookie });
      expect(pass.body).toMatchObject({
        visits: [{ status: 'in', events: [{ kind: 'check_in', gate: 'South Gate' }] }],
      });
      const log = testApp.logged.join('\n');
      expect(log).toContain('visitor_checked_in');
      expect(log).not.toMatch(/Ana Cruz|NAB|drivers_license/);
    });

    it('needs one ID for each person on the pass as it is now', async () => {
      await goOnDuty(rico, south);
      const { id, linkToken } = await newPass();
      const incomplete = { status: 409, body: { code: 'id_checks_incomplete' } };
      expect(await send(linkToken, rico, { idTypes: THREE.slice(1) })).toMatchObject(incomplete);
      expect(await send(linkToken, rico, { idTypes: [...THREE, 'other'] })).toMatchObject(
        incomplete,
      );
      // The member raises the number after the scan.
      await change(id, { people: 4 });
      expect(await send(linkToken)).toMatchObject(incomplete);
      expect(await savedCheckIns()).toEqual(NOTHING);
      expect((await send(linkToken, rico, { idTypes: [...THREE, 'passport'] })).status).toBe(200);
      expect((await savedCheckIns()).ids).toHaveLength(4);
    });

    it('takes no number, name or photo of an ID', async () => {
      await goOnDuty(rico, south);
      const { linkToken } = await newPass();
      for (const more of [
        { idNumbers: ['N01-23'] },
        { idTypes: [...THREE.slice(1), { type: 'passport', number: 'P1' }] },
        { idTypes: [...THREE.slice(1), 'N01-23'] },
        { idTypes: [] },
        { requestKey: 'again' },
      ]) {
        expect((await send(linkToken, rico, more)).status).toBe(400);
      }
      expect(await savedCheckIns()).toEqual(NOTHING);
    });

    it('checks in once when the phone sends it again, also at the same moment', async () => {
      await goOnDuty(rico, south);
      const { linkToken } = await newPass();
      const requestKey = randomUUID();
      const answers = await Promise.all(
        Array.from({ length: 4 }, () => send(linkToken, rico, { requestKey })),
      );
      const [first] = answers;
      expect(first?.body).toMatchObject({ result: 'valid', checkedInAt: expect.any(String) });
      for (const { body } of answers) {
        expect(body).toEqual(first?.body);
      }
      expect((await savedCheckIns()).events).toHaveLength(1);
      expect((await savedCheckIns()).ids).toHaveLength(3);
    });

    it('takes a key only for the pass it was used for', async () => {
      await goOnDuty(rico, south);
      const requestKey = randomUUID();
      const first = await newPass();
      const second = await newPass();
      expect((await send(first.linkToken, rico, { requestKey })).status).toBe(200);
      expect((await send(second.linkToken, rico, { requestKey })).status).toBe(404);
      expect((await savedCheckIns()).events).toHaveLength(1);
    });

    it('leaves nothing half saved when saving fails, and a new try works', async () => {
      await goOnDuty(rico, south);
      const { linkToken } = await newPass();
      const requestKey = randomUUID();
      // The last of the three things to save does not work.
      await testDatabase.db.execute(
        sql`ALTER TABLE id_checks ADD CONSTRAINT broken CHECK (id_type <> 'other')`,
      );
      try {
        expect((await send(linkToken, rico, { requestKey })).status).toBe(500);
      } finally {
        await testDatabase.db.execute(sql`ALTER TABLE id_checks DROP CONSTRAINT broken`);
      }
      expect(await savedCheckIns()).toEqual(NOTHING);
      expect((await send(linkToken, rico, { requestKey })).status).toBe(200);
      expect((await savedCheckIns()).events).toHaveLength(1);
    });

    it('counts only the first of two village gates at the same moment', async () => {
      const ben = await signedInAs(testDatabase, testApp.auth, {
        name: 'Ben Aquino',
        role: 'security',
        hoaId,
      });
      const [phase6] = await testDatabase.across((tx) =>
        tx.select({ id: areas.id }).from(areas).where(eq(areas.name, 'Phase 6')),
      );
      const west = await gate('West Gate', 'village', { hoaId }, phase6?.id ?? 0, ben);
      await goOnDuty(rico, south);
      await goOnDuty(ben, west);
      const { linkToken } = await newPass();

      const answers = await Promise.all([send(linkToken), send(linkToken, ben)]);
      const [event] = (await savedCheckIns()).events;
      expect(answers.map(({ body }) => body)).toContainEqual(
        expect.objectContaining({
          result: 'checked_in_elsewhere',
          otherGates: [event?.gateName],
          checkedInAt: null,
        }),
      );
      expect((await savedCheckIns()).events).toHaveLength(1);
      expect((await savedCheckIns()).visits).toHaveLength(1);
    });

    it('puts the outer gate and the village gate on one visit, also over midnight', async () => {
      await goOnDuty(nilo, outer);
      await goOnDuty(rico, south);
      const { linkToken } = await newPass();
      expect((await send(linkToken, nilo)).body).toMatchObject({ result: 'valid' });
      await testDatabase.across((tx) => tx.update(visits).set({ day: dayInManila(-DAY) }));
      expect((await send(linkToken)).body).toMatchObject({ result: 'valid' });

      const { visits: made, events, ids } = await savedCheckIns();
      expect(made).toHaveLength(1);
      expect(events.map(({ gateName }) => gateName)).toEqual(['East Outer Gate', 'South Gate']);
      expect(ids).toHaveLength(6);
    });

    it('checks a multi-day pass in once a day', async () => {
      await goOnDuty(rico, south);
      const { linkToken } = await newPass({ multiDay: true, endsAt: inManila(3 * DAY) });
      expect((await send(linkToken)).body).toMatchObject({ result: 'valid' });
      expect((await send(linkToken)).body).toMatchObject({ result: 'already_used' });
      // That was yesterday, and the visitor left.
      await testDatabase.across((tx) =>
        tx.update(visits).set({ day: dayInManila(-DAY), status: 'out' }),
      );
      expect((await send(linkToken)).body).toMatchObject({ result: 'valid' });
      expect((await savedCheckIns()).visits).toHaveLength(2);
    });

    it('is refused for a pass that is no good here, and for one of nobody', async () => {
      await goOnDuty(rico, north);
      const { id, linkToken } = await newPass();
      expect((await send(linkToken)).body).toMatchObject({ result: 'wrong_gate' });
      await goOnDuty(rico, south);
      await change(id, { status: 'cancelled' });
      expect((await send(linkToken)).body).toMatchObject({ result: 'cancelled' });

      // Trying codes here counts like scanning them.
      for (let tries = 0; tries < 10; tries += 1) {
        expect((await send('WRNG 2222')).body).toMatchObject({ result: 'not_found', pass: null });
      }
      expect((await send('WRNG 2222')).status).toBe(429);
      expect(await savedCheckIns()).toEqual(NOTHING);
    });

    it('is only for a guard on duty', async () => {
      const { linkToken } = await newPass();
      expect((await send(linkToken)).status).toBe(403);
      expect((await send(linkToken, juan)).status).toBe(403);
      expect((await send(linkToken, { ...rico, cookie: '' })).status).toBe(401);
      expect(await savedCheckIns()).toEqual(NOTHING);
    });

    it('lets a member cancel or check in, never both', async () => {
      await goOnDuty(rico, south);
      const { id, linkToken } = await newPass();
      const [cancelled, checked] = await Promise.all([
        testApp.send('POST', `passes/${String(id)}/cancel`, { cookie: juan.cookie }),
        send(linkToken),
      ]);
      const cameIn = (await savedCheckIns()).events.length === 1;
      expect(cancelled.status).toBe(cameIn ? 409 : 204);
      expect(checked.body).toMatchObject({ result: cameIn ? 'valid' : 'cancelled' });
    });
  });

  describe('checking out', () => {
    const LEFT = { checkedOutAt: expect.any(String) as unknown };
    const NOBODY = { checkedOutAt: null, inside: null };

    it('saves the time and the gate, and tells the member who made the pass', async () => {
      await goOnDuty(rico, south);
      const { id, linkToken, backupCode } = await newPass();
      await checkIn(id, [{ gateId: south, gateName: 'South Gate' }]);
      expect((await scan(linkToken)).body).toMatchObject({
        result: 'already_used',
        inside: { gate: 'South Gate', at: expect.any(String) as unknown },
      });

      expect(await checkOut(backupCode)).toMatchObject({ status: 200, body: LEFT });
      const { visits: made, events } = await savedCheckIns();
      expect(made).toMatchObject([{ status: 'out' }]);
      expect(events[1]).toMatchObject({
        hoaId,
        passId: id,
        visitId: made[0]?.id,
        gateId: south,
        gateName: 'South Gate',
        guardAccountId: rico.accountId,
        kind: 'check_out',
      });
      expect(await saved()).toMatchObject([
        { accountId: juan.accountId, news: { kind: 'checked_out', gateEventId: events[1]?.id } },
      ]);
      await expect.poll(emailsTo).toEqual([juan.email]);
      const [email] = testApp.emails.sent;
      expect(email?.subject).toBe('Your visitor checked out at South Gate');
      expect(email?.text).toContain('Ana Cruz checked out at South Gate');
      expect(email?.text).toContain('Phase 6, Lot 14, Maple Grove');
      expect(email?.text).toMatch(/\d:\d\d [AP]M/);
      expect(email?.text).not.toContain('Rico');

      // The pass is used, and there is nobody left to check out.
      expect((await scan(linkToken)).body).toMatchObject({ result: 'already_used', inside: null });
      expect((await checkOut(linkToken)).body).toMatchObject({ result: 'already_used', ...NOBODY });
      expect(await savedEvents()).toHaveLength(2);
      const log = testApp.logged.join('\n');
      expect(log).toContain('visitor_checked_out');
      expect(log).not.toMatch(/Ana Cruz|NAB/);
    });

    it('is not there for a pass without a check-in', async () => {
      await goOnDuty(rico, south);
      const { linkToken } = await newPass();
      expect((await scan(linkToken)).body).toMatchObject({ result: 'valid', inside: null });
      expect((await checkOut(linkToken)).body).toMatchObject({ result: 'valid', ...NOBODY });
      expect((await checkOut('WRNG 2222')).body).toMatchObject({ result: 'not_found', ...NOBODY });
      expect(await savedCheckIns()).toEqual({ visits: [], events: [], ids: [] });
      expect(await saved()).toEqual([]);
    });

    it('works at any gate of the lot, not only where the visitor came in', async () => {
      const { id, linkToken } = await newPass();
      await checkIn(id, [{ gateId: south, gateName: 'South Gate' }]);
      await goOnDuty(rico, north);
      expect((await checkOut(linkToken)).body).toMatchObject({ result: 'wrong_gate', ...NOBODY });
      await goOnDuty(rico, east);
      expect((await scan(linkToken)).body).toMatchObject({
        result: 'checked_in_elsewhere',
        inside: { gate: 'South Gate' },
      });
      expect((await checkOut(linkToken)).body).toMatchObject(LEFT);
      expect(await kinds()).toEqual([
        ['check_in', 'South Gate'],
        ['check_out', 'East Gate'],
      ]);
      // Not a second time at the gate where they came in.
      await goOnDuty(rico, south);
      expect((await checkOut(linkToken)).body).toMatchObject(NOBODY);
    });

    it('is recorded at the village gate and then at the outer gate, on one visit', async () => {
      await goOnDuty(rico, south);
      await goOnDuty(nilo, outer);
      const { id, linkToken } = await newPass();
      await checkIn(id, [
        { gateId: outer, gateName: 'East Outer Gate' },
        { gateId: south, gateName: 'South Gate' },
      ]);
      expect((await checkOut(linkToken)).body).toMatchObject(LEFT);
      expect((await checkOut(linkToken, nilo)).body).toMatchObject(LEFT);
      expect(await kinds()).toEqual([
        ['check_in', 'East Outer Gate'],
        ['check_in', 'South Gate'],
        ['check_out', 'South Gate'],
        ['check_out', 'East Outer Gate'],
      ]);
      expect(await visitStatuses()).toEqual(['out']);
      expect((await checkOut(linkToken, nilo)).body).toMatchObject(NOBODY);
    });

    it('does not check out at the village someone who only came past the outer gate', async () => {
      await goOnDuty(rico, south);
      const { id, linkToken } = await newPass();
      await checkIn(id, [{ gateId: outer, gateName: 'East Outer Gate' }]);
      expect((await checkOut(linkToken)).body).toMatchObject({ result: 'valid', ...NOBODY });
      expect(await visitStatuses()).toEqual(['in']);
    });

    it.each(['cancelled', 'waiting_approval'] as const)(
      'lets a visitor leave when the pass is %s by then',
      async (status) => {
        await goOnDuty(rico, south);
        const { id, linkToken } = await newPass();
        await checkIn(id, [{ gateId: south, gateName: 'South Gate' }]);
        await change(id, { status });
        expect((await scan(linkToken)).body).toMatchObject({ inside: { gate: 'South Gate' } });
        expect((await checkOut(linkToken)).body).toMatchObject(LEFT);
        expect(await visitStatuses()).toEqual(['out']);
      },
    );

    it('finds a visitor of a multi-day pass who stayed the night', async () => {
      await goOnDuty(rico, south);
      const { id, linkToken } = await newPass({ multiDay: true, endsAt: inManila(3 * DAY) });
      await checkIn(id, [{ gateId: south, gateName: 'South Gate' }], { day: dayInManila(-DAY) });
      expect((await scan(linkToken)).body).toMatchObject({
        result: 'valid',
        inside: { gate: 'South Gate' },
      });
      expect((await checkOut(linkToken)).body).toMatchObject(LEFT);
      // They can come again today.
      expect((await scan(linkToken)).body).toMatchObject({ result: 'valid', inside: null });
    });

    it('is saved once when the phone sends it again, also at the same moment', async () => {
      await goOnDuty(rico, south);
      const { id, linkToken } = await newPass();
      await checkIn(id, [{ gateId: south, gateName: 'South Gate' }]);
      const requestKey = randomUUID();
      const answers = await Promise.all(
        Array.from({ length: 3 }, () => checkOut(linkToken, rico, requestKey)),
      );
      expect(answers[0]?.body).toMatchObject(LEFT);
      for (const { body } of answers) {
        expect(body).toEqual(answers[0]?.body);
      }
      expect(await savedEvents()).toHaveLength(2);
      expect(await saved()).toHaveLength(1);
    });

    it('is only for a guard on duty', async () => {
      const { linkToken } = await newPass();
      expect((await checkOut(linkToken)).status).toBe(403);
      expect((await checkOut(linkToken, juan)).status).toBe(403);
      expect((await checkOut(linkToken, { ...rico, cookie: '' })).status).toBe(401);
      await goOnDuty(rico, south);
      expect((await checkOut(linkToken, rico, 'again')).status).toBe(400);
    });

    it('closes a visit that nobody checked out when its pass ends, and no other', async () => {
      await goOnDuty(rico, south);
      const cameIn = async () => {
        const made = await newPass();
        await checkIn(made.id, [{ gateId: south, gateName: 'South Gate' }]);
        return made;
      };
      const forgotten = await cameIn();
      const left = await cameIn();
      await cameIn();
      expect((await checkOut(left.linkToken)).body).toMatchObject(LEFT);
      const ended = { startsAt: inMinutes(-90), endsAt: inMinutes(-1) };
      await change(forgotten.id, ended);
      await change(left.id, ended);

      const asJuan = () =>
        testApp.send('GET', `passes/${String(forgotten.id)}`, { cookie: juan.cookie });
      const closed = { visits: [{ status: 'closed_no_checkout' }] };
      // Shown at once, and written down within the hour.
      expect((await asJuan()).body).toMatchObject(closed);
      expect((await checkOut(forgotten.linkToken)).body).toMatchObject({
        result: 'expired',
        ...NOBODY,
      });
      expect(await visitStatuses()).toEqual(['in', 'out', 'in']);

      expect(testApp.hourlyJobs.has('forgotten_check_outs')).toBe(true);
      await testApp.closeVisits(new Date());
      await testApp.closeVisits(new Date());
      expect(await visitStatuses()).toEqual(['closed_no_checkout', 'out', 'in']);
      expect((await asJuan()).body).toMatchObject(closed);
    });
  });

  describe('refusing entry', () => {
    it('saves the gate, the guard and the reason, and tells the member who made the pass', async () => {
      await signedInAs(testDatabase, testApp.auth, {
        name: 'Elena Cruz',
        role: 'hoa_member',
        hoaId,
        lotId: lot14,
      });
      await goOnDuty(rico, south);
      const { id, linkToken } = await newPass();

      expect(await refuse(linkToken)).toMatchObject({
        status: 200,
        body: { result: 'valid', refusedAt: expect.any(String) as unknown },
      });
      const refused = await savedEvents();
      expect(refused).toMatchObject([
        {
          hoaId,
          passId: id,
          visitId: null,
          gateId: south,
          gateName: 'South Gate',
          guardAccountId: rico.accountId,
          kind: 'refused',
          reason: 'name_mismatch',
          note: null,
        },
      ]);
      expect(await saved()).toMatchObject([
        {
          hoaId,
          accountId: juan.accountId,
          news: { kind: 'entry_refused', gateEventId: refused[0]?.id },
        },
      ]);
      // Juan made the pass. Elena lives at the same lot and gets nothing.
      await expect.poll(emailsTo).toEqual([juan.email]);
      const [email] = testApp.emails.sent;
      expect(email?.subject).toBe('Your visitor was refused entry at South Gate');
      expect(email?.text).toContain('did not let Ana Cruz in for Phase 6, Lot 14, Maple Grove');
      expect(email?.text).toContain('The name on the ID did not match');
      expect(email?.text).toContain(`/passes/${String(id)}`);
      expect(email?.text).not.toContain('Rico');
    });

    it('leaves the pass as it is, so that it can be fixed and scanned again', async () => {
      await goOnDuty(rico, south);
      const { id, linkToken } = await newPass();
      await refuse(linkToken, rico, { reason: 'too_many_people' });
      const { cookie } = juan;
      const pass = await testApp.send('GET', `passes/${String(id)}`, { cookie });
      expect(pass.body).toMatchObject({ status: 'active', changes: 'all', visits: [] });

      await change(id, { people: 4 });
      expect((await scan(linkToken)).body).toMatchObject({ result: 'valid', pass: { people: 4 } });
      const { body } = await testApp.send('POST', 'check-ins', {
        cookie: rico.cookie,
        body: {
          code: linkToken,
          idTypes: Array.from({ length: 4 }, () => 'passport'),
          requestKey: randomUUID(),
        },
      });
      expect(body).toMatchObject({ checkedInAt: expect.any(String) as unknown });
      expect((await savedEvents()).map(({ kind }) => kind)).toEqual(['refused', 'check_in']);
    });

    it('needs a note for another reason, and takes none for the rest', async () => {
      await goOnDuty(rico, south);
      const { linkToken } = await newPass();
      for (const more of [
        { reason: 'other' },
        { reason: 'other', note: '  ' },
        { reason: 'other', note: 'a'.repeat(201) },
        { reason: 'no_id', note: 'They left it at home.' },
        { reason: 'looks_odd' },
        { requestKey: 'again' },
      ]) {
        expect((await refuse(linkToken, rico, more)).status).toBe(400);
      }
      expect(await savedEvents()).toEqual([]);

      const note = 'They brought a dog that was not announced.';
      expect((await refuse(linkToken, rico, { reason: 'other', note })).status).toBe(200);
      expect(await savedEvents()).toMatchObject([{ reason: 'other', note }]);
      await expect.poll(emailsTo).toEqual([juan.email]);
      expect(testApp.emails.sent[0]?.text).toContain(`The guard wrote: ${note}`);
      // What a guard wrote can be about the visitor, and the trail is kept longer.
      expect(JSON.stringify(await trail())).not.toContain('dog');
      expect(testApp.logged.join('\n')).toContain('entry_refused');
      expect(testApp.logged.join('\n')).not.toMatch(/dog|Ana Cruz/);
    });

    it('is saved once when the phone sends it again', async () => {
      await goOnDuty(rico, south);
      const { linkToken } = await newPass();
      const requestKey = randomUUID();
      const answers = await Promise.all(
        Array.from({ length: 3 }, () => refuse(linkToken, rico, { requestKey })),
      );
      for (const { body } of answers) {
        expect(body).toEqual(answers[0]?.body);
      }
      expect(await savedEvents()).toHaveLength(1);
      expect(await saved()).toHaveLength(1);
      expect(await trail()).toHaveLength(1);
    });

    it('is in the audit trail of the gate’s owner: the HOA, or the estate', async () => {
      const [estate] = await testDatabase.across((tx) => tx.select().from(estates));
      await goOnDuty(rico, south);
      await goOnDuty(nilo, outer);
      const { id, linkToken } = await newPass();
      await refuse(linkToken, nilo, { reason: 'no_id' });
      await refuse(linkToken, rico, { reason: 'refused_id_check' });

      const about = (gateName: string, reason: string) => ({
        passId: id,
        type: 'guest',
        gate: gateName,
        reason,
      });
      expect(await trail()).toEqual([
        expect.objectContaining({
          hoaId: null,
          estateId: estate?.id,
          actorAccountId: nilo.accountId,
          details: about('East Outer Gate', 'no_id'),
        }),
        expect.objectContaining({
          hoaId,
          estateId: null,
          actorAccountId: rico.accountId,
          details: about('South Gate', 'refused_id_check'),
        }),
      ]);
      // The member hears about both.
      expect(await saved()).toHaveLength(2);
    });

    it('is not for a pass that is no good here, and says why', async () => {
      await goOnDuty(rico, north);
      const { id, linkToken } = await newPass();
      const nothing = { refusedAt: null };
      expect((await refuse(linkToken)).body).toMatchObject({ result: 'wrong_gate', ...nothing });
      await goOnDuty(rico, south);
      await change(id, { status: 'cancelled' });
      expect((await refuse(linkToken)).body).toMatchObject({ result: 'cancelled', ...nothing });
      expect((await refuse('WRNG 2222')).body).toMatchObject({ result: 'not_found', ...nothing });
      expect(await savedEvents()).toEqual([]);
      expect(await saved()).toEqual([]);
    });

    it('is only for a guard on duty', async () => {
      const { linkToken } = await newPass();
      expect((await refuse(linkToken)).status).toBe(403);
      expect((await refuse(linkToken, juan)).status).toBe(403);
      expect((await refuse(linkToken, { ...rico, cookie: '' })).status).toBe(401);
      expect(await savedEvents()).toEqual([]);
    });

    it('is saved when the email service is down, and the email follows', async () => {
      await goOnDuty(rico, south);
      const { linkToken } = await newPass();
      testApp.emails.goDown();
      expect((await refuse(linkToken)).status).toBe(200);
      await expect.poll(() => testApp.logged.join('\n')).toContain('gate_email_not_sent');
      testApp.emails.comeBack();
      await testApp.retryGateEmails(inMinutes(60));
      expect(emailsTo()).toEqual([juan.email]);
    });
  });

  describe('the way to the lot after a check-in', () => {
    const NOT_FOUND = { status: 404, body: { code: 'not_found' } };

    it('starts at the gate where the visitor came in, not at the main one', async () => {
      await publishMap();
      await goOnDuty(rico, south);

      // Everything there is: no street, no other lot or gate, and nobody's name.
      expect(await way(await letIn())).toMatchObject({ status: 200 });
      expect((await way(await letIn())).body).toEqual({
        map: {
          gate: { name: 'South Gate', shape: SOUTH },
          lot: { name: 'Phase 6, Lot 14', shape: HOME },
          route: {
            kind: 'along_roads',
            line: { type: 'LineString', coordinates: [SOUTH.coordinates, HOME.coordinates] },
          },
        },
      });
    });

    it('shows an estate’s guard only the lot when their gate is not on the map', async () => {
      await publishMap();
      await goOnDuty(nilo, outer);

      expect((await way(await letIn(nilo), nilo)).body).toEqual({
        map: {
          gate: null,
          lot: { name: 'Phase 6, Lot 14', shape: HOME },
          route: { kind: 'no_gate', line: null },
        },
      });
    });

    it('has no map when none is published, or the lot is not on it, and the visitor is in', async () => {
      await goOnDuty(rico, south);
      const key = await letIn();
      expect(await way(key)).toMatchObject({ status: 200, body: { map: null } });
      await publishMap(null);
      expect(await way(key)).toMatchObject({ status: 200, body: { map: null } });
      expect((await savedCheckIns()).events).toHaveLength(1);
    });

    it('is only for the guard who let them in, at that gate', async () => {
      await publishMap();
      await goOnDuty(rico, south);
      await goOnDuty(nilo, outer);
      const key = await letIn();

      expect(await way(key, nilo)).toMatchObject(NOT_FOUND);
      expect(await way(randomUUID())).toMatchObject(NOT_FOUND);
      expect((await way('1')).status).toBe(400);
      expect((await way(key, juan)).status).toBe(403);
      expect((await way(key, { ...rico, cookie: '' })).status).toBe(401);
      await goOnDuty(rico, east);
      expect(await way(key)).toMatchObject(NOT_FOUND);
    });
  });

  describe('after too many wrong codes', () => {
    const PAUSED = { status: 429, body: { code: 'scans_paused' } };
    let maria: Person;

    beforeEach(async () => {
      maria = await signedInAs(testDatabase, testApp.auth, {
        name: 'Maria Lim',
        role: 'hoa_admin',
        hoaId,
      });
    });

    const wrongScansOf = async (guard: Person, count: number) => {
      const statuses: number[] = [];
      for (let made = 0; made < count; made += 1) {
        statuses.push((await scan(`WRNG 2${String(made).padStart(3, '0')}`, guard)).status);
      }
      return statuses;
    };

    it('pauses the guard at the 11th in 5 minutes, also for a good pass, and goes on after 5', async () => {
      await goOnDuty(rico, south);
      const { linkToken } = await newPass();
      expect(await wrongScansOf(rico, 10)).toEqual(Array.from({ length: 10 }, () => 200));
      // Good passes don't count, and the 10 don't stop them yet.
      expect((await scan(linkToken)).body).toMatchObject({ result: 'valid' });

      expect(await scan('WRNG 2222')).toMatchObject(PAUSED);
      expect(await scan(linkToken)).toMatchObject({
        status: 429,
        body: { message: expect.stringContaining('again in 5 minutes') as unknown },
      });
      await wait(4);
      expect(await scan(linkToken)).toMatchObject({
        status: 429,
        body: { message: expect.stringContaining('again in 1 minute.') as unknown },
      });
      await wait(1);
      expect((await scan(linkToken)).body).toMatchObject({ result: 'valid' });
      expect(await wrongScansOf(rico, 10)).not.toContain(429);
    });

    it('counts a QR code of something else, and forgets what is older than 5 minutes', async () => {
      await goOnDuty(rico, south);
      expect((await scan(null)).body).toMatchObject({ result: 'not_found', pass: null });
      await wrongScansOf(rico, 9);
      await wait(6);
      await wrongScansOf(rico, 9);
      expect((await scan(null)).status).toBe(200);
      expect(await scan(null)).toMatchObject(PAUSED);
    });

    it('counts scans sent at the same moment, and at another gate', async () => {
      await goOnDuty(rico, south);
      const answers = await Promise.all(Array.from({ length: 15 }, () => scan('WRNG 2222')));
      expect(answers.filter(({ status }) => status === 200)).toHaveLength(10);
      await goOnDuty(rico, north);
      expect(await scan('WRNG 2222')).toMatchObject(PAUSED);
      // One pause, one alert.
      expect(await saved()).toHaveLength(1);
    });

    it('tells the admins of the gate once, in the app and by email, and nobody else', async () => {
      await goOnDuty(rico, south);
      await wrongScansOf(rico, 13);

      await expect.poll(emailsTo).toEqual([maria.email]);
      const [email] = testApp.emails.sent;
      expect(email?.subject).toBe('Scanning was paused at South Gate');
      expect(email?.text).toContain('Rico Santos');
      expect(email?.text).not.toContain('WRNG');
      expect(await saved()).toMatchObject([
        {
          hoaId,
          estateId: null,
          accountId: maria.accountId,
          news: { kind: 'scans_paused', gateName: 'South Gate', guardAccountId: rico.accountId },
        },
      ]);
      expect(testApp.logged.join('\n')).toContain('scans_paused');
      expect(testApp.logged.join('\n')).not.toContain('WRNG');
    });

    it('tells the estate’s admins about a gate of the estate, and other guards go on', async () => {
      const [estate] = await testDatabase.across((tx) => tx.select().from(estates));
      const rosa = await signedInAs(testDatabase, testApp.auth, {
        name: 'Rosa Garcia',
        role: 'estate_admin',
        estateId: estate?.id ?? 0,
      });
      await goOnDuty(nilo, outer);
      await goOnDuty(rico, south);
      await wrongScansOf(nilo, 11);

      await expect.poll(emailsTo).toEqual([rosa.email]);
      expect((await scan((await newPass()).linkToken)).body).toMatchObject({ result: 'valid' });
    });

    it('sends the email later when the email service is down', async () => {
      await goOnDuty(rico, south);
      testApp.emails.goDown();
      expect((await wrongScansOf(rico, 11)).at(-1)).toBe(429);
      await expect.poll(() => testApp.logged.join('\n')).toContain('gate_email_not_sent');

      testApp.emails.comeBack();
      await testApp.retryGateEmails(inMinutes(5));
      expect(emailsTo()).toEqual([]);
      await Promise.all([
        testApp.retryGateEmails(inMinutes(60)),
        testApp.retryGateEmails(inMinutes(60)),
      ]);
      expect(emailsTo()).toEqual([maria.email]);
      await testApp.retryGateEmails(inMinutes(120));
      expect(emailsTo()).toHaveLength(1);
      // The message in the app stays.
      expect(await saved()).toMatchObject([{ emailAfter: null }]);
    });

    it('gives up on an email after 3 days', async () => {
      await goOnDuty(rico, south);
      testApp.emails.goDown();
      await wrongScansOf(rico, 11);
      await expect.poll(() => testApp.logged.join('\n')).toContain('gate_email_not_sent');
      testApp.emails.comeBack();
      await testApp.retryGateEmails(new Date(Date.now() + 4 * DAY));

      expect(emailsTo()).toEqual([]);
      expect(await saved()).toMatchObject([{ emailAfter: null }]);
    });
  });

  it('logs the result, and nothing about the visitor or the code', async () => {
    await goOnDuty(rico, south);
    const { id, linkToken, backupCode } = await newPass();
    await scan(linkToken);
    await scan(backupCode);
    await scan('made-up-token');

    const log = testApp.logged.join('\n');
    expect(log).toContain('pass_scanned');
    expect(log).toContain(`"passId":${String(id)}`);
    for (const secret of [linkToken, backupCode, 'made-up-token', 'Ana Cruz', 'Birthday', '5521']) {
      expect(log).not.toContain(secret);
    }
  });
});
