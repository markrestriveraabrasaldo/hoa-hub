import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createHoa, signedInAs, type TestHoa } from '../../test/hoas.js';
import { type Answer, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { estates } from '../auth/auth.schema.js';
import { gateEvents, gates, passes } from './gate-pass.schema.js';
import { notifications } from '../notifications/notifications.schema.js';

type Person = Awaited<ReturnType<typeof signedInAs>>;

const HOUR = 60 * 60 * 1000;
const testDatabase = openTestDatabase();

/** This long from now, as a clock in Manila shows it. */
const inManila = (fromNow: number): string =>
  new Date(Date.now() + fromNow + 8 * HOUR).toISOString().slice(0, 16);
const idOf = ({ body }: Answer): number => z.object({ id: z.number() }).parse(body).id;
const saved = () =>
  testDatabase.across((tx) => tx.select().from(notifications).orderBy(notifications.id));
const kindsIn = ({ body }: Answer) =>
  z
    .object({ items: z.array(z.object({ kind: z.string() })) })
    .parse(body)
    .items.map(({ kind }) => kind);

/** Moves the start of a pass to a moment ago. */
const start = (passId: number) =>
  testDatabase.across((tx) =>
    tx
      .update(passes)
      .set({ startsAt: sql`now() - interval '1 second'` })
      .where(eq(passes.id, passId)),
  );

/** The passes spec, "Member notifications". What a scan saves is in `scans.controller.spec.ts`. */
describe('notifications', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let lot14: number;
  let juan: Person;
  /** Lives at the same lot as Juan. */
  let ana: Person;
  /** Lives at another lot. */
  let ben: Person;
  let maria: Person;
  let rico: Person;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    greenfield = await createHoa(testDatabase, 'Greenfield Village', ['Lot 14', 'Lot 22']);
    const { hoaId } = greenfield;
    [lot14 = 0] = greenfield.lotIds;
    const as = (person: Parameters<typeof signedInAs>[2]) =>
      signedInAs(testDatabase, testApp.auth, person);
    juan = await as({ name: 'Juan Cruz', role: 'hoa_member', hoaId, lotId: lot14 });
    ana = await as({ name: 'Ana Reyes', role: 'hoa_member', hoaId, lotId: lot14 });
    ben = await as({
      name: 'Ben Torres',
      role: 'hoa_member',
      hoaId,
      lotId: greenfield.lotIds[1] ?? 0,
    });
    maria = await as({ name: 'Maria Lim', role: 'hoa_admin', hoaId });
    rico = await as({ name: 'Rico Santos', role: 'security', hoaId });
    testApp.emails.comeBack();
    testApp.emails.sent.length = 0;
    testApp.logged.length = 0;
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  const list = ({ cookie }: Person, query = '') =>
    testApp.send('GET', `notifications${query}`, { cookie });
  const create = async ({ cookie }: Person = juan) =>
    idOf(
      await testApp.send('POST', `lots/${String(lot14)}/passes`, {
        cookie,
        body: {
          visitorName: 'BuildRight crew',
          type: 'construction',
          note: '',
          people: 4,
          plateNumber: '',
          multiDay: false,
          startsAt: inManila(2 * HOUR),
          endsAt: inManila(7 * HOUR),
        },
      }),
    );
  const decide = (passId: number, how: 'approve' | 'reject') =>
    testApp.send('POST', `passes/${String(passId)}/${how}`, {
      cookie: maria.cookie,
      ...(how === 'reject' ? { body: { reason: 'No work permit yet' } } : {}),
    });
  const emailsTo = () => testApp.emails.sent.map(({ to }) => to);
  it('tells who made the pass that it was approved, in the app and by email', async () => {
    const passId = await create();
    expect((await decide(passId, 'approve')).status).toBe(204);

    expect((await list(juan)).body).toMatchObject({
      total: 1,
      timeZone: 'Asia/Manila',
      items: [
        {
          kind: 'pass_approved',
          passId,
          visitorName: 'BuildRight crew',
          lotName: 'Lot 14',
          startsAt: expect.any(String) as unknown,
          gate: null,
          guard: null,
        },
      ],
    });
    await expect.poll(emailsTo).toEqual([juan.email]);
    const [email] = testApp.emails.sent;
    expect(email?.subject).toBe('Your gate pass was approved');
    expect(email?.text).toContain('BuildRight crew for Lot 14, Greenfield Village was approved');
    expect(email?.text).toContain(`/passes/${String(passId)}`);
  });

  it('tells them why it was rejected', async () => {
    const passId = await create();
    expect((await decide(passId, 'reject')).status).toBe(204);
    expect((await list(juan)).body).toMatchObject({
      items: [{ kind: 'pass_rejected', passId, rejectionReason: 'No work permit yet' }],
    });
    await expect.poll(emailsTo).toEqual([juan.email]);
    expect(testApp.emails.sent[0]?.text).toContain('Reason: No work permit yet');
  });

  it('tells them once when nobody approved it in time', async () => {
    const late = await create();
    await create();
    await start(late);
    // Two runs at the same moment are one message.
    await Promise.all([
      testApp.closeLateApprovals(new Date()),
      testApp.closeLateApprovals(new Date()),
    ]);
    await testApp.closeLateApprovals(new Date());

    expect((await list(juan)).body).toMatchObject({
      total: 1,
      items: [{ kind: 'pass_not_approved', passId: late }],
    });
    await expect.poll(emailsTo).toEqual([juan.email]);
    expect(testApp.emails.sent[0]?.subject).toBe('Your gate pass was not approved in time');
    expect((await decide(late, 'approve')).status).toBe(409);
    expect(testApp.logged.join('\n')).toContain('passes_not_approved');
    expect(testApp.logged.join('\n')).not.toContain('BuildRight');
  });

  it('tells them about each pass when several were late', async () => {
    const late = [await create(), await create()];
    for (const passId of late) {
      await start(passId);
    }
    await testApp.closeLateApprovals(new Date());

    expect(kindsIn(await list(juan))).toEqual(['pass_not_approved', 'pass_not_approved']);
    await expect.poll(emailsTo).toEqual([juan.email, juan.email]);
  });

  it('runs that check every hour', () => {
    expect(testApp.hourlyJobs.has('late_approvals')).toBe(true);
  });

  it('tells nobody else, at the lot or at another', async () => {
    await decide(await create(), 'approve');
    for (const person of [ana, ben, maria]) {
      expect((await list(person)).body).toMatchObject({ total: 0, items: [] });
    }
    await expect.poll(emailsTo).toEqual([juan.email]);
  });

  it('does not tell an admin what they decided about their own pass', async () => {
    await decide(await create(maria), 'approve');
    expect(await saved()).toEqual([]);
  });

  it('is in the app while the email service is down, and emails it later', async () => {
    testApp.emails.goDown();
    expect((await decide(await create(), 'approve')).status).toBe(204);
    expect(kindsIn(await list(juan))).toEqual(['pass_approved']);
    await expect.poll(() => testApp.logged.join('\n')).toContain('gate_email_not_sent');

    testApp.emails.comeBack();
    await testApp.retryGateEmails(new Date(Date.now() + HOUR));
    expect(emailsTo()).toEqual([juan.email]);
    expect(kindsIn(await list(juan))).toEqual(['pass_approved']);
  });

  it('has the gate, the newest first, one page at a time, and never the guard', async () => {
    const passId = await create();
    await decide(passId, 'approve');
    await testDatabase.across(async (tx) => {
      const { hoaId } = greenfield;
      const [gate] = await tx
        .insert(gates)
        .values({ hoaId, kind: 'village', name: 'South Gate' })
        .returning({ id: gates.id });
      const [event] = await tx
        .insert(gateEvents)
        .values({
          hoaId,
          passId,
          gateId: gate?.id ?? 0,
          gateName: 'South Gate',
          guardAccountId: rico.accountId,
          kind: 'refused',
          reason: 'other',
          note: 'No boots',
        })
        .returning({ id: gateEvents.id });
      await tx.insert(notifications).values({
        hoaId,
        accountId: juan.accountId,
        news: { kind: 'entry_refused', gateEventId: event?.id ?? 0 },
      });
    });
    const all = await list(juan);
    expect(kindsIn(all)).toEqual(['entry_refused', 'pass_approved']);
    expect(all.body).toMatchObject({
      items: [{ gate: 'South Gate', reason: 'other', note: 'No boots', passId, people: 4 }, {}],
    });
    expect(JSON.stringify(all.body)).not.toContain('Rico');
    const second = await list(juan, '?page=2&pageSize=1');
    expect(kindsIn(second)).toEqual(['pass_approved']);
    expect(second.body).toMatchObject({ total: 2 });
  });

  it('tells an Estate Admin about the estate’s gates', async () => {
    const [estate] = await testDatabase.db
      .insert(estates)
      .values({ name: 'Greenwoods Estate' })
      .returning();
    const estateId = estate?.id ?? 0;
    const rosa = await signedInAs(testDatabase, testApp.auth, {
      name: 'Rosa Garcia',
      role: 'estate_admin',
      estateId,
    });
    await testDatabase.across((tx) =>
      tx.insert(notifications).values({
        estateId,
        accountId: rosa.accountId,
        news: {
          kind: 'scans_paused',
          gateName: 'East Outer Gate',
          guardAccountId: rico.accountId,
        },
      }),
    );
    expect((await list(rosa)).body).toMatchObject({
      total: 1,
      items: [
        { kind: 'scans_paused', gate: 'East Outer Gate', guard: 'Rico Santos', passId: null },
      ],
    });
  });

  /** The hoa-news spec, "What is new". */
  it('is new until the person looks, up to what they saw', async () => {
    const countOf = async ({ cookie }: Person) =>
      (await testApp.send('GET', 'notifications/new-count', { cookie })).body;
    const see = ({ cookie }: Person, upToId: number) =>
      testApp.send('POST', 'notifications/seen', { cookie, body: { upToId } });
    const newOnes = async () =>
      z
        .object({ items: z.array(z.object({ isNew: z.boolean() })) })
        .parse((await list(juan)).body)
        .items.map(({ isNew }) => isNew);
    expect(await countOf(juan)).toEqual({ count: 0 });
    await decide(await create(), 'approve');
    await decide(await create(), 'approve');
    const [first, second] = await saved();
    expect(await countOf(juan)).toEqual({ count: 2 });

    // Somebody else's looking changes nothing.
    expect((await see(ana, second?.id ?? 0)).status).toBe(204);
    expect(await countOf(juan)).toEqual({ count: 2 });

    // The second one came in after Juan opened the list.
    await see(juan, first?.id ?? 0);
    expect(await countOf(juan)).toEqual({ count: 1 });
    expect(await newOnes()).toEqual([true, false]);
    await see(juan, second?.id ?? 0);
    expect(await countOf(juan)).toEqual({ count: 0 });
    expect(
      (await testApp.send('GET', 'notifications/new-count', { cookie: rico.cookie })).status,
    ).toBe(403);
    expect((await see(rico, 1)).status).toBe(403);
  });

  it('is not for a guard, or for anyone who is not signed in', async () => {
    expect((await list(rico)).status).toBe(403);
    expect((await testApp.send('GET', 'notifications')).status).toBe(401);
  });
});
