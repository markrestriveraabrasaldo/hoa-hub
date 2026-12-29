import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHoa, signedInAs, type TestHoa } from '../../test/hoas.js';
import { startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { areas, auditEntries, estates, hoaAreas, lots } from '../auth/auth.schema.js';
import { gateCoverages, type GateKind, gates, logbookEntries } from './gate-pass.schema.js';

type Person = Awaited<ReturnType<typeof signedInAs>>;
type Owner = { readonly hoaId: number } | { readonly estateId: number };

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const testDatabase = openTestDatabase();

/** This long before now, as a clock in Manila showed it. */
const inManila = (ago: number): string =>
  new Date(Date.now() - ago + 8 * HOUR).toISOString().slice(0, 16);
const saved = () => testDatabase.across((tx) => tx.select().from(logbookEntries));
const trail = () =>
  testDatabase.across((tx) =>
    tx.select().from(auditEntries).where(eq(auditEntries.action, 'logbook_visit_added')),
  );
const wrong = (field: string) => ({
  status: 400,
  body: { code: 'invalid_input', fields: [{ field }] },
});

function idOf(rows: readonly { readonly id: number }[]): number {
  const [row] = rows;
  if (row === undefined) {
    throw new Error('The database did not return the new row.');
  }
  return row.id;
}

/** A gate that covers one area. */
const gate = (name: string, kind: GateKind, owner: Owner, areaId: number) =>
  testDatabase.across(async (tx) => {
    const gateId = idOf(
      await tx
        .insert(gates)
        .values({ ...owner, kind, name })
        .returning(),
    );
    await tx.insert(gateCoverages).values({ ...owner, gateId, areaId });
    return gateId;
  });

/**
 * The gate-check spec, "Logbook entries". Maple Grove and Aspen Court are in
 * Greenwoods Estate, whose outer gate covers only Maple. Riverside is in none.
 */
describe('the paper logbook', () => {
  let testApp: TestApp;
  let maple: TestHoa;
  let aspen: TestHoa;
  let estateId: number;
  let lot14: number;
  let aspenLot: number;
  let south: number;
  let aspenGate: number;
  let outer: number;
  let maria: Person;
  let rosa: Person;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    maple = await createHoa(testDatabase, 'Maple Grove', ['Phase 6, Lot 14', 'Phase 6, Lot 2']);
    aspen = await createHoa(testDatabase, 'Aspen Court', ['Lot 1']);
    [lot14 = 0] = maple.lotIds;
    [aspenLot = 0] = aspen.lotIds;
    estateId = idOf(
      await testDatabase.db.insert(estates).values({ name: 'Greenwoods Estate' }).returning(),
    );
    const { village, phase6 } = await villageOf('Maple', maple);
    const { phase6: aspenPhase } = await villageOf('Aspen', aspen);
    south = await gate('South Gate', 'village', { hoaId: maple.hoaId }, phase6);
    aspenGate = await gate('Aspen Gate', 'village', { hoaId: aspen.hoaId }, aspenPhase);
    outer = await gate('East Outer Gate', 'outer', { estateId }, village);
    maria = await person('Maria Lim', 'hoa_admin');
    rosa = await signedInAs(testDatabase, testApp.auth, {
      name: 'Rosa Garcia',
      role: 'estate_admin',
      estateId,
    });
    testApp.logged.length = 0;
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  const person = (name: string, role: 'hoa_admin' | 'security' | 'hoa_member') =>
    signedInAs(testDatabase, testApp.auth, {
      name,
      role,
      hoaId: maple.hoaId,
      ...(role === 'hoa_member' ? { lotId: lot14 } : {}),
    });

  /** A village with one phase, where all lots of the HOA are. */
  const villageOf = (name: string, { hoaId }: TestHoa) =>
    testDatabase.across(async (tx) => {
      const village = idOf(
        await tx.insert(areas).values({ kind: 'village', name, estateId }).returning(),
      );
      const phase6 = idOf(
        await tx
          .insert(areas)
          .values({ kind: 'phase', name: 'Phase 6', parentId: village })
          .returning(),
      );
      await tx.insert(hoaAreas).values({ hoaId, areaId: village });
      await tx.update(lots).set({ areaId: phase6 }).where(eq(lots.hoaId, hoaId));
      return { village, phase6 };
    });

  const add = (more: object = {}, { cookie }: { cookie: string } = maria) =>
    testApp.send('POST', 'logbook', {
      cookie,
      body: {
        gateId: south,
        lotId: lot14,
        visitorName: 'Lito Garcia',
        cameInAt: inManila(DAY + HOUR),
        leftAt: inManila(DAY),
        requestKey: randomUUID(),
        ...more,
      },
    });
  const findLots = (gateId: number, { cookie }: Person, search = '') =>
    testApp.send('GET', `logbook/lots?gateId=${String(gateId)}&search=${search}`, { cookie });

  it('saves a visit of yesterday, and writes it in the audit trail without the visitor', async () => {
    expect(await add()).toMatchObject({
      status: 201,
      body: {
        visitorName: 'Lito Garcia',
        gate: 'South Gate',
        lotName: 'Phase 6, Lot 14',
        hoaName: 'Maple Grove',
        timeZone: 'Asia/Manila',
      },
    });
    const [entry] = await saved();
    expect(entry).toMatchObject({
      hoaId: maple.hoaId,
      lotId: lot14,
      gateId: south,
      gateName: 'South Gate',
      visitorName: 'Lito Garcia',
      enteredByAccountId: maria.accountId,
    });
    // As the clock in Manila showed it.
    const minute = 60 * 1000;
    expect(Date.now() - (entry?.cameInAt.getTime() ?? 0) - DAY - HOUR).toBeLessThan(2 * minute);
    expect((entry?.leftAt?.getTime() ?? 0) - (entry?.cameInAt.getTime() ?? 0)).toBe(HOUR);

    expect(await trail()).toMatchObject([
      {
        hoaId: maple.hoaId,
        estateId: null,
        actorAccountId: maria.accountId,
        targetId: south,
        details: {
          entryId: entry?.id,
          gate: 'South Gate',
          lot: 'Phase 6, Lot 14',
          day: inManila(DAY + HOUR).slice(0, 10),
        },
      },
    ]);
    expect(JSON.stringify(await trail())).not.toContain('Lito');
    expect(testApp.logged.join('\n')).toContain('logbook_visit_added');
    expect(testApp.logged.join('\n')).not.toContain('Lito');
  });

  it('takes a visit up to 7 days later, and refuses one of 8 days ago', async () => {
    const tooOld = await add({ cameInAt: inManila(8 * DAY), leftAt: null });
    expect(tooOld).toMatchObject(wrong('cameInAt'));
    expect(await saved()).toEqual([]);
    expect(await trail()).toEqual([]);
    expect((await add({ cameInAt: inManila(7 * DAY), leftAt: null })).status).toBe(201);
    expect(await saved()).toMatchObject([{ leftAt: null }]);
  });

  it('refuses times that can’t be, and a visit without a name', async () => {
    expect(await add({ cameInAt: inManila(-HOUR), leftAt: null })).toMatchObject(wrong('cameInAt'));
    expect(await add({ leftAt: inManila(-HOUR) })).toMatchObject(wrong('leftAt'));
    expect(await add({ leftAt: inManila(2 * DAY) })).toMatchObject(wrong('leftAt'));
    expect(await add({ cameInAt: '2026-02-30T10:00' })).toMatchObject(wrong('cameInAt'));
    expect(await add({ visitorName: ' ' })).toMatchObject(wrong('visitorName'));
    expect(await saved()).toEqual([]);
  });

  it('is saved once when it is sent again', async () => {
    const requestKey = randomUUID();
    const body = { requestKey, cameInAt: inManila(DAY), leftAt: null };
    const answers = await Promise.all([add(body), add(body), add(body)]);
    for (const answer of answers) {
      expect(answer).toMatchObject({ status: 201, body: answers[0].body });
    }
    expect(await saved()).toHaveLength(1);
    expect(await trail()).toHaveLength(1);
  });

  it('is not for a member or a guard', async () => {
    for (const role of ['hoa_member', 'security'] as const) {
      const someone = await person(role === 'security' ? 'Rico Santos' : 'Juan Cruz', role);
      expect((await add({}, someone)).status).toBe(403);
      expect((await findLots(south, someone)).status).toBe(403);
    }
    const nilo = await signedInAs(testDatabase, testApp.auth, {
      name: 'Nilo Garcia',
      role: 'security',
      estateId,
    });
    expect((await add({ gateId: outer }, nilo)).status).toBe(403);
    expect((await add({}, { cookie: '' })).status).toBe(401);
    expect(await saved()).toEqual([]);
  });

  it('keeps an HOA Admin to their own gates and lots', async () => {
    expect(await add({ gateId: aspenGate })).toMatchObject(wrong('gateId'));
    expect(await add({ gateId: outer })).toMatchObject(wrong('gateId'));
    expect(await add({ lotId: aspenLot })).toMatchObject(wrong('lotId'));
    expect((await findLots(aspenGate, maria)).status).toBe(404);
    expect((await findLots(south, maria)).body).toEqual({
      items: [
        { id: maple.lotIds[1], name: 'Phase 6, Lot 2', hoaName: 'Maple Grove' },
        { id: lot14, name: 'Phase 6, Lot 14', hoaName: 'Maple Grove' },
      ],
      total: 2,
    });
    expect((await findLots(south, maria, '14')).body).toMatchObject({ total: 1 });
    expect(await saved()).toEqual([]);
  });

  it('lets an Estate Admin do the same for the gates of the estate and the lots they cover', async () => {
    expect((await add({ gateId: outer }, rosa)).status).toBe(201);
    expect(await saved()).toMatchObject([{ hoaId: maple.hoaId, gateId: outer }]);
    expect(await trail()).toMatchObject([
      {
        hoaId: null,
        estateId,
        actorAccountId: rosa.accountId,
        details: { gate: 'East Outer Gate', lot: 'Maple Grove, Phase 6, Lot 14' },
      },
    ]);

    // The village's own gate is not the estate's, and the outer gate does not cover Aspen.
    expect(await add({ gateId: south }, rosa)).toMatchObject(wrong('gateId'));
    expect(await add({ gateId: outer, lotId: aspenLot }, rosa)).toMatchObject(wrong('lotId'));
    expect((await findLots(south, rosa)).status).toBe(404);
    expect((await findLots(outer, rosa)).body).toMatchObject({
      items: [{ name: 'Phase 6, Lot 2' }, { name: 'Phase 6, Lot 14' }],
      total: 2,
    });
    expect(await saved()).toHaveLength(1);
  });
});
