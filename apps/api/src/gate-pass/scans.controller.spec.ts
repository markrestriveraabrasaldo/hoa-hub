import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createHoa, signedInAs } from '../../test/hoas.js';
import { startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { areas, estates, hoaAreas, lots, memberships } from '../auth/auth.schema.js';
import {
  gateCoverages,
  gateEvents,
  type GateKind,
  gates,
  guardAssignments,
  passes,
  visits,
} from './gate-pass.schema.js';

type Person = Awaited<ReturnType<typeof signedInAs>>;
type Owner = { readonly hoaId: number } | { readonly estateId: number };

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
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
  const goOnDuty = async (guard: Person, gateId: number) => {
    const { cookie } = guard;
    expect((await testApp.send('PUT', 'gate-duty', { cookie, body: { gateId } })).status).toBe(204);
  };
  const scan = (code: string, { cookie }: Person = rico) =>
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
          visitId,
          ...at,
          guardAccountId: rico.accountId,
          kind: 'check_in' as const,
        })),
      );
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
      pass: {
        visitorName: 'Ana Cruz',
        type: 'guest',
        note: 'Birthday visit',
        people: 3,
        plateNumber: 'NAB5521',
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
          body: { result: 'not_found', gate: 'South Gate', otherGates: [], pass: null },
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

    const notFound = { result: 'not_found', otherGates: [], pass: null };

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
