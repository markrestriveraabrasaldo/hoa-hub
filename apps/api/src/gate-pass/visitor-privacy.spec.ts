import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHoa, signedInAs, type TestHoa } from '../../test/hoas.js';
import { startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { gateEvents, gates, idChecks, logbookEntries, passes, visits } from './gate-pass.schema.js';
import { notifications } from '../notifications/notifications.schema.js';

type Person = Awaited<ReturnType<typeof signedInAs>>;

const HOUR = 60 * 60 * 1000;
const START = new Date('2026-03-01T02:00:00.000Z');
const END = new Date('2026-03-01T10:00:00.000Z');
/** The job runs every hour, so these are the runs just before and at the moment. */
const DAY_90 = new Date('2026-05-30T10:00:00.000Z');
const YEAR_1 = new Date('2027-03-01T10:00:00.000Z');
const justBefore = (moment: Date) => new Date(moment.getTime() - HOUR);

const testDatabase = openTestDatabase();

const everything = () =>
  testDatabase.across(async (tx) => ({
    passes: await tx.select().from(passes),
    visits: await tx.select().from(visits),
    events: await tx.select().from(gateEvents).orderBy(gateEvents.id),
    ids: await tx.select().from(idChecks),
    told: await tx.select().from(notifications),
    logbook: await tx.select().from(logbookEntries),
  }));

/** The passes spec, "Visitor details are erased after 90 days". */
describe('what is kept of visitors', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let juan: Person;
  let maria: Person;
  let rico: Person;
  let passId: number;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    testApp.logged.length = 0;
    greenfield = await createHoa(testDatabase, 'Greenfield Village', ['Lot 14']);
    const { hoaId, lotIds } = greenfield;
    const [lotId = 0] = lotIds;
    const person = (name: string, role: 'hoa_member' | 'hoa_admin' | 'security') =>
      signedInAs(testDatabase, testApp.auth, {
        name,
        role,
        hoaId,
        ...(role === 'hoa_member' ? { lotId } : {}),
      });
    juan = await person('Juan Cruz', 'hoa_member');
    maria = await person('Maria Lim', 'hoa_admin');
    rico = await person('Rico Santos', 'security');
    passId = await visitOf(lotId, 'Ana Cruz', START, END);
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  /** A visitor who was refused, then came in, and one from the logbook at the same time. */
  const visitOf = (lotId: number, visitorName: string, startsAt: Date, endsAt: Date) =>
    testDatabase.across(async (tx) => {
      const { hoaId } = greenfield;
      const [gate] = await tx
        .insert(gates)
        .values({ hoaId, kind: 'village', name: `Gate of ${visitorName}` })
        .returning({ id: gates.id });
      const gateId = gate?.id ?? 0;
      const [pass] = await tx
        .insert(passes)
        .values({
          hoaId,
          lotId,
          createdByAccountId: juan.accountId,
          visitorName,
          type: 'guest',
          note: 'Brings a cake',
          people: 2,
          plateNumber: 'ABC1234',
          startsAt,
          endsAt,
          multiDay: false,
          status: 'active',
          codeSeed: visitorName,
          linkTokenHash: visitorName,
          backupCodeHash: visitorName,
        })
        .returning({ id: passes.id });
      const id = pass?.id ?? 0;
      const [visit] = await tx
        .insert(visits)
        .values({ hoaId, passId: id, day: startsAt.toISOString().slice(0, 10), status: 'out' })
        .returning({ id: visits.id });
      const event = {
        hoaId,
        passId: id,
        gateId,
        gateName: 'North Gate',
        guardAccountId: rico.accountId,
        createdAt: startsAt,
      };
      const events = await tx
        .insert(gateEvents)
        .values([
          { ...event, kind: 'refused', reason: 'other', note: `${visitorName} forgot something` },
          { ...event, kind: 'check_in', visitId: visit?.id ?? 0 },
        ])
        .returning({ id: gateEvents.id });
      const [refused, checkIn] = events.map((row) => row.id);
      await tx.insert(idChecks).values({ hoaId, gateEventId: checkIn ?? 0, idType: 'passport' });
      const told = { hoaId, accountId: juan.accountId, createdAt: startsAt };
      await tx.insert(notifications).values([
        { ...told, news: { kind: 'pass_approved', passId: id } },
        { ...told, news: { kind: 'entry_refused', gateEventId: refused ?? 0 } },
        { ...told, news: { kind: 'checked_in', gateEventId: checkIn ?? 0 } },
      ]);
      await tx.insert(logbookEntries).values({
        hoaId,
        lotId,
        gateId,
        gateName: 'North Gate',
        visitorName: `${visitorName} on paper`,
        cameInAt: endsAt,
        enteredByAccountId: maria.accountId,
        requestKey: randomUUID(),
      });
      return id;
    });

  it('is everything until 90 days after the pass ended', async () => {
    const before = await everything();
    await testApp.forgetVisitors(justBefore(DAY_90));
    expect(await everything()).toEqual(before);
    expect(testApp.logged.join('\n')).not.toContain('visitors_forgotten');
  });

  it('is the visit without who it was after 90 days', async () => {
    const before = await everything();
    await testApp.forgetVisitors(DAY_90);
    // Running late or twice changes nothing more.
    await testApp.forgetVisitors(justBefore(YEAR_1));

    const after = await everything();
    expect(JSON.stringify(after)).not.toMatch(/Ana Cruz (?:forgot|on paper)|cake|ABC1234/);
    expect(after.passes).toMatchObject([
      { visitorName: 'Visitor', note: null, plateNumber: null, people: 2, startsAt: START },
    ]);
    expect(after.logbook).toMatchObject([{ visitorName: 'Visitor', gateName: 'North Gate' }]);
    expect(after.events).toMatchObject([
      { kind: 'refused', reason: 'other', note: null, guardAccountId: rico.accountId },
      { kind: 'check_in', guardAccountId: rico.accountId },
    ]);
    expect(after.visits).toEqual(before.visits);
    expect(after.ids).toEqual(before.ids);

    const { cookie } = maria;
    expect((await testApp.send('GET', `passes/${String(passId)}`, { cookie })).body).toMatchObject({
      visitorName: 'Visitor',
      lotName: 'Lot 14',
    });
    const log = await testApp.send('GET', 'gate-log?day=2026-03-01', { cookie });
    expect(log.status).toBe(200);
    expect(JSON.stringify(log.body)).toContain('"visitorName":"Visitor"');
    expect(JSON.stringify(log.body)).not.toContain('Ana');
    const lines = testApp.logged.filter((line) => line.includes('visitors_forgotten'));
    expect(lines).toHaveLength(1);
    expect(lines.join('')).not.toContain('Ana');
  });

  it('has no reason for a rejection after 90 days', async () => {
    // Until then the database asks for one.
    await expect(
      testDatabase.across((tx) => tx.update(passes).set({ status: 'rejected' })),
    ).rejects.toMatchObject({ cause: { constraint: 'passes_rejection_reason_valid' } });
    await testDatabase.across((tx) =>
      tx.update(passes).set({ status: 'rejected', rejectionReason: 'Ana Cruz has no permit' }),
    );
    await testApp.forgetVisitors(DAY_90);
    expect((await everything()).passes).toMatchObject([
      { status: 'rejected', visitorName: 'Visitor', rejectionReason: null },
    ]);
  });

  it('is nothing after 1 year, and newer visits stay', async () => {
    const [lotId = 0] = greenfield.lotIds;
    const day = 24 * HOUR;
    const newer = await visitOf(
      lotId,
      'Carlo Diaz',
      new Date(START.getTime() + day),
      new Date(END.getTime() + day),
    );
    await testApp.forgetVisitors(justBefore(YEAR_1));
    expect((await everything()).passes).toHaveLength(2);

    await testApp.forgetVisitors(YEAR_1);
    const left = await everything();
    expect(left.passes.map(({ id }) => id)).toEqual([newer]);
    expect(left.visits.map((visit) => visit.passId)).toEqual([newer]);
    expect(left.events.map((event) => event.passId)).toEqual([newer, newer]);
    expect(left.ids).toHaveLength(1);
    expect(left.told).toHaveLength(3);
    expect(left.logbook).toHaveLength(1);

    await testApp.forgetVisitors(new Date(YEAR_1.getTime() + day));
    expect(Object.values(await everything()).flat()).toEqual([]);
  });

  it('runs every hour', () => {
    expect(testApp.hourlyJobs.has('visitor_privacy')).toBe(true);
  });
});
