import { randomUUID } from 'node:crypto';
import { and, asc, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createHoa, signedInAs } from '../../test/hoas.js';
import { startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { auditEntries, areas, estates, hoaAreas, lots, memberships } from '../auth/auth.schema.js';
import { notifications } from '../notifications/notifications.schema.js';
import { clockIn, dayIn, daysBefore, monthsAfter, weekdayOf } from '../payments/hoa-calendar.js';
import { gateCoverages, gates, guardAssignments, passes, visits } from './gate-pass.schema.js';

type Person = Awaited<ReturnType<typeof signedInAs>>;

const MANILA = 'Asia/Manila';
const testDatabase = openTestDatabase();
const today = () => dayIn(MANILA, new Date());
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];

const change = (passId: number, values: Partial<typeof passes.$inferInsert>) =>
  testDatabase.across((tx) => tx.update(passes).set(values).where(eq(passes.id, passId)));
/** A pass for tomorrow. */
const guest = () => ({
  visitorName: 'Ana Cruz',
  type: 'guest',
  people: 1,
  multiDay: false,
  startsAt: `${daysBefore(today(), -1)}T08:00`,
  endsAt: `${daysBefore(today(), -1)}T09:00`,
});
function first<T>(rows: readonly T[]): T {
  const [row] = rows;
  if (row === undefined) {
    throw new Error('The database did not return the new row.');
  }
  return row;
}

/** The household-staff spec. */
describe('a pass for household staff', () => {
  let testApp: TestApp;
  let hoaId: number;
  let lot14: number;
  let juan: Person;
  let anna: Person;
  let maria: Person;
  let rico: Person;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    const hoa = await createHoa(testDatabase, 'Maple Grove', ['Lot 14', 'Lot 15']);
    ({ hoaId } = hoa);
    [lot14 = 0] = hoa.lotIds;
    const signIn = (name: string, role: 'hoa_member' | 'hoa_admin' | 'security') =>
      signedInAs(testDatabase, testApp.auth, {
        name,
        role,
        hoaId,
        ...(role === 'hoa_member' ? { lotId: lot14 } : {}),
      });
    juan = await signIn('Juan Cruz', 'hoa_member');
    anna = await signIn('Anna Cruz', 'hoa_member');
    maria = await signIn('Maria Lim', 'hoa_admin');
    rico = await signIn('Rico Santos', 'security');
    const gateId = await testDatabase.across(async (tx) => {
      const estate = first(
        await tx.insert(estates).values({ name: 'Greenwoods Estate' }).returning(),
      );
      const village = first(
        await tx
          .insert(areas)
          .values({ kind: 'village', name: 'Maple', estateId: estate.id })
          .returning(),
      );
      await tx.insert(hoaAreas).values({ hoaId, areaId: village.id });
      await tx.update(lots).set({ areaId: village.id }).where(eq(lots.id, lot14));
      const gate = first(
        await tx.insert(gates).values({ hoaId, kind: 'village', name: 'Main Gate' }).returning(),
      );
      await tx.insert(gateCoverages).values({ hoaId, gateId: gate.id, areaId: village.id });
      const guard = first(
        await tx.select().from(memberships).where(eq(memberships.accountId, rico.accountId)),
      );
      await tx.insert(guardAssignments).values({ hoaId, gateId: gate.id, membershipId: guard.id });
      return gate.id;
    });
    await send('PUT', 'gate-duty', rico, { gateId });
    testApp.emails.sent.length = 0;
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  const send = (
    method: 'GET' | 'POST' | 'PUT' | 'PATCH',
    path: string,
    { cookie }: Person,
    body?: object,
  ) => testApp.send(method, path, { cookie, ...(body === undefined ? {} : { body }) });
  const create = (more: object = {}, person = juan, lotId = lot14) =>
    send('POST', `lots/${String(lotId)}/staff-passes`, person, {
      visitorName: 'Tina Ramos',
      workDays: EVERY_DAY,
      workFrom: '00:00',
      workTo: '23:59',
      months: 6,
      ...more,
    });
  const newPass = async (more: object = {}, person = juan) => {
    const { id } = z.object({ id: z.number() }).parse((await create(more, person)).body);
    return id;
  };
  const approve = (id: number) => send('POST', `passes/${String(id)}/approve`, maria);
  const one = async (id: number, person = juan) =>
    (await send('GET', `passes/${String(id)}`, person)).body;
  /** Approved, with the code that the guard types. */
  const approved = async (more: object = {}) => {
    const id = await newPass(more);
    expect((await approve(id)).status).toBe(204);
    const { linkToken: code } = z.object({ linkToken: z.string() }).parse(await one(id));
    return { id, code };
  };
  const scan = async (code: string) => (await send('POST', 'scans', rico, { code })).body;
  const checkIn = async (code: string) =>
    (
      await send('POST', 'check-ins', rico, {
        code,
        idTypes: ['national_id'],
        requestKey: randomUUID(),
      })
    ).body;
  const checkOut = async (code: string) =>
    (await send('POST', 'check-outs', rico, { code, requestKey: randomUUID() })).body;
  const act = (id: number, what: 'pause' | 'resume' | 'cancel', person = juan) =>
    send('POST', `passes/${String(id)}/${what}`, person);
  const cameIn = { checkedInAt: expect.any(String) as unknown };
  const left = { checkedOutAt: expect.any(String) as unknown };

  describe('making one', () => {
    it('waits for an admin once, starts now and ends after the months', async () => {
      const id = await newPass({ workDays: [6, 1, 3], workFrom: '07:00', workTo: '18:00' });
      expect(await one(id)).toMatchObject({
        type: 'staff',
        visitorName: 'Tina Ramos',
        people: 1,
        multiDay: true,
        workDays: [1, 3, 6],
        workFrom: '07:00',
        workTo: '18:00',
        pausedAt: null,
        status: 'waiting_approval',
        changes: 'pause_or_stop',
        // 6 PM in Manila.
        endsAt: `${monthsAfter(today(), 6)}T10:00:00.000Z`,
      });
      expect((await send('GET', 'pass-approvals', maria)).body).toMatchObject({
        total: 1,
        items: [{ visitorName: 'Tina Ramos', workDays: [1, 3, 6] }],
      });

      // It started at once, and it can still be approved after days.
      expect((await approve(id)).status).toBe(204);
      expect(await one(id)).toMatchObject({ status: 'active' });
    });

    it.each([
      ['no days', { workDays: [] }, 'workDays', 'Pick the days they come.'],
      ['a day twice', { workDays: [1, 1] }, 'workDays', 'Pick the days they come.'],
      [
        'hours over midnight',
        { workFrom: '22:00', workTo: '06:00' },
        'workTo',
        'Pick a time after the start. A pass can’t go past midnight.',
      ],
      ['no hours', { workFrom: '' }, 'workFrom', 'Pick a time.'],
      ['a year', { months: 12 }, 'months', 'Pick how long they work for you.'],
    ])('refuses %s', async (_, more, field, message) => {
      expect(await create(more)).toMatchObject({
        status: 400,
        body: { fields: [{ field, message }] },
      });
    });

    it('is for the member’s own lot, and never comes from the form for visitors', async () => {
      const [, lot15 = 0] = (
        await testDatabase.across((tx) => tx.select({ id: lots.id }).from(lots).orderBy(lots.id))
      ).map(({ id }) => id);
      expect((await create({}, juan, lot15)).status).toBe(404);
      expect((await create({}, rico)).status).toBe(403);
      expect(
        await send('POST', `lots/${String(lot14)}/passes`, juan, {
          visitorName: 'Tina Ramos',
          type: 'staff',
          people: 1,
          multiDay: true,
          startsAt: `${today()}T00:00`,
          endsAt: `${today()}T23:59`,
        }),
      ).toMatchObject({ status: 400, body: { fields: [{ field: 'type' }] } });
    });
  });

  describe('at the gate', () => {
    it('lets them in once a day, on every work day', async () => {
      const { id, code } = await approved();
      expect(await scan(code)).toMatchObject({
        result: 'valid',
        pass: { type: 'staff', workDays: EVERY_DAY, workFrom: '00:00', workTo: '23:59' },
      });
      expect(await checkIn(code)).toMatchObject(cameIn);
      expect(await checkIn(code)).toMatchObject({ result: 'already_used', checkedInAt: null });
      expect(await checkOut(code)).toMatchObject(left);
      expect(await scan(code)).toMatchObject({ result: 'already_used' });

      // The next day.
      await testDatabase.across((tx) =>
        tx
          .update(visits)
          .set({ day: daysBefore(today(), 1) })
          .where(eq(visits.passId, id)),
      );
      expect(await checkIn(code)).toMatchObject(cameIn);
      expect(await one(id)).toMatchObject({ visits: [{ status: 'out' }, { status: 'in' }] });
    });

    it('says that today is not a work day', async () => {
      const { id, code } = await approved();
      const weekday = weekdayOf(today());
      await change(id, { workDays: EVERY_DAY.filter((day) => day !== weekday) });
      expect(await scan(code)).toMatchObject({ result: 'not_a_work_day' });
      expect(await checkIn(code)).toMatchObject({ result: 'not_a_work_day', checkedInAt: null });
      await change(id, { workDays: [weekday] });
      expect(await scan(code)).toMatchObject({ result: 'valid' });
    });

    it('says when it is outside the hours, and still lets them leave', async () => {
      const { id, code } = await approved();
      expect(await checkIn(code)).toMatchObject(cameIn);
      const isMorning = clockIn(MANILA, new Date()) < '12:00';
      await change(id, isMorning ? { workFrom: '12:00' } : { workTo: '11:59' });
      const other = await approved(isMorning ? { workFrom: '12:00' } : { workTo: '11:59' });
      expect(await scan(other.code)).toMatchObject({ result: 'outside_work_hours' });
      expect(await checkOut(code)).toMatchObject(left);
    });

    it('is told in the app and not by email, every day', async () => {
      const { code } = await approved();
      testApp.emails.sent.length = 0;
      await checkIn(code);
      await checkOut(code);
      const saved = await testDatabase.across((tx) =>
        tx
          .select({ news: notifications.news, emailAfter: notifications.emailAfter })
          .from(notifications)
          .where(eq(notifications.accountId, juan.accountId))
          .orderBy(notifications.id),
      );
      expect(saved.slice(-2)).toMatchObject([
        { news: { kind: 'checked_in' }, emailAfter: null },
        { news: { kind: 'checked_out' }, emailAfter: null },
      ]);
    });
  });

  describe('pausing and stopping', () => {
    it('lets nobody in while it is paused, and works again after that', async () => {
      const { id, code } = await approved();
      expect((await act(id, 'pause')).status).toBe(204);
      expect(await one(id)).toMatchObject({ pausedAt: expect.any(String) as unknown });
      expect(await scan(code)).toMatchObject({ result: 'paused' });
      expect(await checkIn(code)).toMatchObject({ result: 'paused', checkedInAt: null });
      expect(
        (await testApp.send('POST', 'visitor-pass', { body: { token: code } })).body,
      ).toMatchObject({
        pausedAt: expect.any(String) as unknown,
      });
      expect((await act(id, 'resume')).status).toBe(204);
      expect(await scan(code)).toMatchObject({ result: 'valid' });
    });

    it('stops for good, also after they came, and lets them leave', async () => {
      const { id, code } = await approved();
      await checkIn(code);
      expect((await act(id, 'cancel')).status).toBe(204);
      expect(await scan(code)).toMatchObject({
        result: 'cancelled',
        inside: { gate: 'Main Gate' },
      });
      expect(await checkOut(code)).toMatchObject(left);
      expect((await act(id, 'resume')).status).toBe(409);
    });

    it('is in the audit trail each time, whoever does it, and once when pressed twice', async () => {
      const { id } = await approved();
      const other = await approved();
      for (const what of ['pause', 'pause', 'resume', 'resume', 'cancel'] as const) {
        await act(id, what);
      }
      await act(other.id, 'cancel', maria);

      const entries = await testDatabase.across((tx) =>
        tx.select().from(auditEntries).orderBy(asc(auditEntries.id)),
      );
      expect(
        entries
          .filter(({ action }) => action !== 'pass_approved')
          .map(({ action, actorAccountId, targetType, targetId, details }) => [
            action,
            actorAccountId,
            `${targetType} ${String(targetId)}`,
            details,
          ]),
      ).toEqual([
        ['pass_paused', juan.accountId, `lot ${String(lot14)}`, { passId: id, type: 'staff' }],
        ['pass_resumed', juan.accountId, `lot ${String(lot14)}`, { passId: id, type: 'staff' }],
        ['pass_cancelled', juan.accountId, `lot ${String(lot14)}`, { passId: id, type: 'staff' }],
        [
          'pass_cancelled',
          maria.accountId,
          `lot ${String(lot14)}`,
          { passId: other.id, type: 'staff' },
        ],
      ]);
    });

    it('is for the person who made it. An admin can only stop it', async () => {
      const { id } = await approved();
      expect((await act(id, 'pause', anna)).status).toBe(403);
      expect((await act(id, 'cancel', anna)).status).toBe(403);
      expect((await act(id, 'pause', rico)).status).toBe(403);
      expect(await one(id, maria)).toMatchObject({ changes: 'stop' });
      expect((await act(id, 'pause', maria)).status).toBe(403);
      expect((await act(id, 'cancel', maria)).status).toBe(204);
      expect(await one(id)).toMatchObject({ status: 'cancelled' });
    });

    it('comes after the visitors in the list', async () => {
      await newPass();
      await send('POST', `lots/${String(lot14)}/passes`, juan, guest());
      expect((await send('GET', 'passes', juan)).body).toMatchObject({
        items: [{ type: 'guest' }, { type: 'staff' }],
      });
    });

    it('can’t be given other days or times, and a pass for a visitor can’t be paused', async () => {
      const { id } = await approved();
      expect(await send('PATCH', `passes/${String(id)}`, juan, { people: 3 })).toMatchObject({
        status: 409,
        body: { code: 'staff_pass_fixed' },
      });
      const made = await send('POST', `lots/${String(lot14)}/passes`, juan, guest());
      const { id: guestId } = z.object({ id: z.number() }).parse(made.body);
      expect((await act(guestId, 'pause')).status).toBe(404);
    });

    it('stops when the person who made it is removed, also after they came', async () => {
      const { id, code } = await approved();
      await checkIn(code);
      const place = first(
        await testDatabase.across((tx) =>
          tx
            .select()
            .from(memberships)
            .where(
              and(eq(memberships.accountId, juan.accountId), eq(memberships.status, 'active')),
            ),
        ),
      );
      expect((await send('POST', `members/${String(place.id)}/remove`, maria)).status).toBe(204);
      expect(await one(id, maria)).toMatchObject({ status: 'cancelled' });
      expect(await scan(code)).toMatchObject({ result: 'cancelled' });
    });
  });
});
