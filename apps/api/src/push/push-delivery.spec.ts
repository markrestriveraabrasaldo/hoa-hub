import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createAccount, signInCookie } from '../../test/accounts.js';
import { idOf, membershipIdOf, type Person, postFields } from '../../test/announcements.js';
import { newDevice, savedDevices, turnOn } from '../../test/devices.js';
import { turnFeature } from '../../test/features.js';
import { type FormFields, formOf } from '../../test/forms.js';
import { createHoa, signedInAs, type TestHoa } from '../../test/hoas.js';
import { startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { accounts, areas, auditEntries, hoaAreas, lots } from '../auth/auth.schema.js';
import { gateCoverages, gates, guardAssignments, passes } from '../gate-pass/gate-pass.schema.js';
import { notifications } from '../notifications/notifications.schema.js';
import { duesSettings } from '../payments/payments.schema.js';
import { pushDevices, pushSends } from './push.schema.js';

const testDatabase = openTestDatabase();
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
type SavedNews = (typeof notifications.$inferInsert)['news'];

const fromNow = (ms: number) => new Date(Date.now() + ms);
/** This long from now, as a clock in Manila shows it. */
const inManila = (ms: number) => fromNow(ms + 8 * HOUR).toISOString();
const one = async <T extends { id: number }>(rows: Promise<T[]>) => (await rows)[0]?.id ?? 0;
const waiting = async () =>
  (await testDatabase.across((tx) => tx.select().from(notifications))).filter(
    ({ pushAfter }) => pushAfter !== null,
  ).length;
const sends = () => testDatabase.across((tx) => tx.select().from(pushSends));

/** What goes to phones, when, and when not: tasks 1.5, 1.6, 1.8 and 1.10 of add-phone-notifications. */
describe('sending to phones', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let riverside: TestHoa;
  let lot14: number;
  let maria: Person;
  let juan: Person;
  let ana: Person;
  let rico: Person;
  let liza: Person;
  let sam: Person;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    testApp.pushes.reset();
    testApp.emails.sent.length = 0;
    testApp.emails.comeBack();
    greenfield = await createHoa(testDatabase, 'Greenfield Village', ['Lot 14']);
    riverside = await createHoa(testDatabase, 'Riverside Homes', ['Lot 1']);
    [lot14 = 0] = greenfield.lotIds;
    const { hoaId } = greenfield;
    for (const hoa of [greenfield, riverside]) {
      await turnFeature(testDatabase, hoa.hoaId, 'phone_notifications', true);
      await turnFeature(testDatabase, hoa.hoaId, 'announcements', true);
    }
    const as = (person: Parameters<typeof signedInAs>[2]): Promise<Person> =>
      signedInAs(testDatabase, testApp.auth, person);
    maria = await as({ name: 'Maria Lim', role: 'hoa_admin', hoaId });
    juan = await as({ name: 'Juan Cruz', role: 'hoa_member', hoaId, lotId: lot14 });
    ana = await as({ name: 'Ana Reyes', role: 'hoa_member', hoaId, lotId: lot14 });
    rico = await as({ name: 'Rico Santos', role: 'security', hoaId });
    liza = await as({ name: 'Liza Tan', role: 'hoa_admin', hoaId: riverside.hoaId });
    const owner = await createAccount(testApp.auth, testDatabase.db, 'Sam Navarro', {
      productOwner: true,
    });
    sam = { ...owner, cookie: await signInCookie(testApp.auth, owner.email) };
    testApp.logged.length = 0;
  });

  afterEach(async () => {
    await testApp.announcementEmailsTried();
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  /** Turns a device on, and forgets its first notification. */
  const on = async (person: Person, device = newDevice()) => {
    expect((await turnOn(testApp, person, device, true)).status).toBe(204);
    return device.address;
  };
  const sentTo = (address: string) => testApp.pushes.sentTo(address);
  const post = async (more: FormFields = {}, { cookie }: Person = maria) => {
    const made = await testApp.send('POST', 'announcements', {
      cookie,
      body: formOf(postFields({ title: 'No water on Saturday', ...more })),
    });
    return idOf(made.body);
  };
  /** News as another module saves it, in an HOA of its own. */
  const save = (
    news: SavedNews,
    { accountId }: Person = juan,
    { hoaId, at = new Date() }: { hoaId?: number; at?: Date } = {},
  ) =>
    testDatabase.across((tx) =>
      tx.insert(notifications).values({
        hoaId: hoaId ?? greenfield.hoaId,
        accountId,
        news,
        pushAfter: at,
        createdAt: at,
      }),
    );
  const PAYMENT: SavedNews = {
    kind: 'payment_approved',
    paymentId: 7,
    amount: 150_000,
    claimed: 150_000,
    currency: 'PHP',
  };
  const paused = (gateName = 'North Gate'): SavedNews => ({
    kind: 'scans_paused',
    gateName,
    guardAccountId: rico.accountId,
  });
  const sendNow = () => testApp.sendWaitingPushes(new Date());
  const later = (ms: number) => testApp.sendWaitingPushes(fromNow(ms));
  const bellOf = async ({ cookie }: Person) =>
    z
      .object({ items: z.array(z.object({ kind: z.string() })) })
      .parse((await testApp.send('GET', 'notifications', { cookie })).body)
      .items.map(({ kind }) => kind);

  const turnGroup = async ({ cookie }: Person, group: string) => {
    const body = { isOn: false };
    expect((await testApp.send('PUT', `push/groups/${group}`, { cookie, body })).status).toBe(204);
  };
  const outcome = async () => ({
    tries: testApp.pushes.tries.length,
    waiting: await waiting(),
  });
  /** The switch of the Product Owner. */
  const turn = (isOn: boolean) =>
    testApp.send('PUT', `hoas/${String(greenfield.hoaId)}/features/phone_notifications`, {
      cookie: sam.cookie,
      body: { isOn },
    });

  /** A gate where Rico is on duty, and a pass of Juan for a visitor who may come in now. */
  const visitorAtTheGate = async () => {
    const { hoaId } = greenfield;
    const gateId = await testDatabase.across(async (tx) => {
      const village = await one(
        tx.insert(areas).values({ kind: 'village', name: 'Greenfield' }).returning(),
      );
      const phase = await one(
        tx.insert(areas).values({ kind: 'phase', name: 'Phase 1', parentId: village }).returning(),
      );
      await tx.insert(hoaAreas).values({ hoaId, areaId: village });
      await tx.update(lots).set({ areaId: phase }).where(eq(lots.id, lot14));
      const gate = await one(
        tx.insert(gates).values({ hoaId, kind: 'village', name: 'North Gate' }).returning(),
      );
      await tx.insert(gateCoverages).values({ hoaId, gateId: gate, areaId: phase });
      return gate;
    });
    const membershipId = await membershipIdOf(testDatabase, rico.accountId);
    await testDatabase.across((tx) =>
      tx.insert(guardAssignments).values({ hoaId, gateId, membershipId }),
    );
    await testApp.send('PUT', 'gate-duty', { cookie: rico.cookie, body: { gateId } });
    const made = await testApp.send('POST', `lots/${String(lot14)}/passes`, {
      cookie: juan.cookie,
      body: {
        visitorName: 'Ana Cruz',
        type: 'guest',
        note: 'Birthday visit',
        people: 1,
        plateNumber: 'NAB 5521',
        multiDay: false,
        startsAt: inManila(HOUR).slice(0, 16),
        endsAt: inManila(5 * HOUR).slice(0, 16),
      },
    });
    const passId = idOf(made.body);
    await testDatabase.across((tx) =>
      tx
        .update(passes)
        .set({ startsAt: fromNow(-HOUR) })
        .where(eq(passes.id, passId)),
    );
    const { body } = await testApp.send('GET', `passes/${String(passId)}`, juan);
    const code = z.object({ linkToken: z.string() }).parse(body).linkToken;
    const act = (path: string, more: object) =>
      testApp.send('POST', path, {
        cookie: rico.cookie,
        body: { code, requestKey: randomUUID(), ...more },
      });
    return { passId, checkIn: () => act('check-ins', { idTypes: ['national_id'] }) };
  };

  /** Juan sends in a payment, and Maria decides on it. */
  const payment = async (decision: 'approve' | 'reject') => {
    await testDatabase.across((tx) =>
      tx
        .insert(duesSettings)
        .values({ hoaId: greenfield.hoaId, paymentDetails: 'Cash at the office' }),
    );
    const made = await testApp.send('POST', `lots/${String(lot14)}/payments`, {
      cookie: juan.cookie,
      body: formOf({
        submissionKey: randomUUID(),
        amount: '1500',
        paidOn: inManila(-24 * HOUR).slice(0, 10),
        method: 'gcash',
        referenceNumber: 'GC-1234567',
      }),
    });
    const id = idOf(made.body);
    const decided = await testApp.send('POST', `payments/${String(id)}/${decision}`, {
      cookie: maria.cookie,
      body:
        decision === 'approve'
          ? { version: 1, amountReceived: '1500' }
          : { version: 1, reason: 'No matching GCash transfer found' },
    });
    expect(decided.status).toBe(204);
    return id;
  };

  describe('what is sent', () => {
    it('Visitor at the gate', async () => {
      const phone = await on(juan);
      const { passId, checkIn } = await visitorAtTheGate();
      expect((await checkIn()).body).toMatchObject({ checkedInAt: expect.any(String) as unknown });

      expect(testApp.pushes.taken).toEqual([
        {
          address: phone,
          message: {
            title: 'Greenfield Village',
            body: 'Your visitor checked in at North Gate.',
            path: `/passes/${String(passId)}?hoa=${String(greenfield.hoaId)}`,
            tag: `pass-${String(passId)}-${String(greenfield.hoaId)}`,
            keepSeconds: 3600,
            isUrgent: true,
          },
        },
      ]);
      // No name, no plate and no note, anywhere in what is sent.
      expect(JSON.stringify(testApp.pushes.taken)).not.toMatch(/Ana|Cruz|NAB|Birthday/);
      expect(await bellOf(juan)).toEqual(['checked_in']);
    });

    it.each([
      ['approve', 'Your payment was approved.'],
      ['reject', 'Your payment was rejected.'],
    ] as const)('Payment decided: %s', async (decision, body) => {
      const phone = await on(juan);
      const id = await payment(decision);
      expect(sentTo(phone)).toEqual([body]);
      const [sent] = testApp.pushes.taken;
      expect(sent?.message).toMatchObject({
        path: `/bills/payments/${String(id)}?hoa=${String(greenfield.hoaId)}`,
        keepSeconds: 24 * 3600,
        isUrgent: false,
      });
      // Neither the amount nor the reason.
      expect(JSON.stringify(sent?.message)).not.toMatch(/1,?500|GCash|transfer/);
    });

    it('Announcement', async () => {
      const phones = await Promise.all([maria, juan, ana, rico].map((person) => on(person)));
      const id = await post();
      for (const phone of phones) {
        expect(sentTo(phone)).toEqual(['No water on Saturday']);
      }
      expect(testApp.pushes.taken).toHaveLength(4);
      expect(testApp.pushes.taken[0]?.message.path).toBe(
        `/announcements/${String(id)}?hoa=${String(greenfield.hoaId)}`,
      );
    });

    it('Announcement title', async () => {
      const phone = await on(juan);
      await post({ important: 'true', text: 'The main line is repaired near the clubhouse.' });
      expect(sentTo(phone)).toEqual(['Important: No water on Saturday']);
      expect(JSON.stringify(testApp.pushes.taken)).not.toContain('clubhouse');
    });

    it('Two devices', async () => {
      const phone = await on(juan);
      const computer = await on(juan);
      await post();
      expect([sentTo(phone), sentTo(computer)]).toEqual([
        ['No water on Saturday'],
        ['No water on Saturday'],
      ]);
    });

    it('Nobody turned it on', async () => {
      await post({ important: 'true' });
      await testApp.announcementEmailsTried();
      expect(testApp.pushes.tries).toEqual([]);
      expect(await waiting()).toBe(0);
      expect(await bellOf(juan)).toEqual(['announcement']);
      expect(testApp.emails.sentTo(juan.email)).toHaveLength(1);
    });

    it('Guard and a post for residents', async () => {
      const guards = await on(rico);
      const juans = await on(juan);
      await post({ audience: 'residents' });
      expect(sentTo(juans)).toHaveLength(1);
      expect(sentTo(guards)).toEqual([]);
      const rows = await testDatabase.across((tx) =>
        tx.select().from(notifications).where(eq(notifications.accountId, rico.accountId)),
      );
      expect(rows).toEqual([]);
    });

    it('Another HOA', async () => {
      const lizas = await on(liza);
      const juans = await on(juan);
      await post();
      await save(PAYMENT);
      await sendNow();
      expect(sentTo(juans)).toHaveLength(2);
      expect(sentTo(lizas)).toEqual([]);
      await post({ title: 'Meeting on Sunday' }, liza);
      expect(sentTo(lizas)).toEqual(['Meeting on Sunday']);
      expect(sentTo(juans)).toHaveLength(2);
    });

    it('Emails stay', async () => {
      await on(juan);
      await payment('approve');
      await expect.poll(() => testApp.emails.sentTo(juan.email)).toHaveLength(1);
    });
  });

  describe('guards and announcements', () => {
    it('Post that is not Important', async () => {
      const phone = await on(rico);
      await post();
      await testApp.announcementEmailsTried();
      await testApp.retryAnnouncementEmails(fromNow(HOUR));
      expect(sentTo(phone)).toEqual(['No water on Saturday']);
      expect(testApp.emails.sent).toEqual([]);
    });

    it('Guard asks for the bell', async () => {
      await on(rico);
      await post();
      for (const path of ['notifications', 'notifications/new-count']) {
        expect((await testApp.send('GET', path, rico)).status).toBe(403);
      }
    });

    it('Count of readers', async () => {
      const phone = await on(rico);
      const id = await post();
      expect(sentTo(phone)).toHaveLength(1);
      const count = async () =>
        (await testApp.send('GET', `announcements/${String(id)}`, maria)).body;
      // Maria, who wrote it, out of herself, Juan, Ana and Rico.
      expect(await count()).toMatchObject({ admin: { seenBy: { seen: 1, readers: 4 } } });
      await testApp.send('GET', `announcements/${String(id)}`, juan);
      expect(await count()).toMatchObject({ admin: { seenBy: { seen: 2, readers: 4 } } });
    });
  });

  describe('groups', () => {
    it('Group turned off', async () => {
      const phones = [await on(juan), await on(juan)];
      const { checkIn } = await visitorAtTheGate();
      await turnGroup(juan, 'visitors');
      await checkIn();
      expect(phones.flatMap(sentTo)).toEqual([]);
      expect(await bellOf(juan)).toEqual(['checked_in']);
      expect(await waiting()).toBe(0);
    });

    it('Other groups stay on', async () => {
      const phone = await on(juan);
      await turnGroup(juan, 'visitors');
      await post();
      expect(sentTo(phone)).toEqual(['No water on Saturday']);
    });

    it('Policy pages changed', async () => {
      const phone = await on(juan);
      for (const group of ['visitors', 'payments', 'announcements']) {
        await turnGroup(juan, group);
      }
      await save({ kind: 'pages_changed' });
      await sendNow();
      expect(sentTo(phone)).toEqual(['The privacy policy and the terms were changed.']);
    });
  });

  describe('when nothing is sent', () => {
    const SKIPPED = { tries: 0, waiting: 0 };

    it('Removed member', async () => {
      await on(juan);
      const member = String(await membershipIdOf(testDatabase, juan.accountId));
      testApp.pushes.behave('down');
      await post();
      testApp.pushes.reset();
      await testApp.send('POST', `members/${member}/remove`, { cookie: maria.cookie });
      expect(await savedDevices(testDatabase)).toEqual([]);
      await later(HOUR);
      expect(await outcome()).toEqual(SKIPPED);
    });

    it('Locked or waiting for approval', async () => {
      await on(juan);
      await testDatabase.db
        .update(accounts)
        .set({ lockedUntil: fromNow(HOUR) })
        .where(eq(accounts.id, juan.accountId));
      await save(PAYMENT);
      await sendNow();
      expect(await outcome()).toEqual(SKIPPED);
    });

    it.each(['DELETE', 'end'])('Post deleted before sending, or ended: %s', async (how) => {
      await on(juan);
      testApp.pushes.behave('down');
      const id = await post();
      testApp.pushes.reset();
      const path = `announcements/${String(id)}`;
      const gone =
        how === 'end'
          ? await testApp.send('POST', `${path}/end`, { cookie: maria.cookie })
          : await testApp.send('DELETE', path, { cookie: maria.cookie });
      expect(gone.status).toBeLessThan(300);
      await later(HOUR);
      expect(await outcome()).toEqual(SKIPPED);
    });

    it('nothing of a feature that was turned off', async () => {
      await on(juan);
      await turnFeature(testDatabase, greenfield.hoaId, 'dues', false);
      await save(PAYMENT);
      await sendNow();
      expect(await outcome()).toEqual(SKIPPED);
    });
  });

  describe('carrying services that fail', () => {
    it('Carrying service is down', async () => {
      const phone = await on(juan);
      testApp.pushes.behave('down');
      await payment('approve');
      expect(await bellOf(juan)).toEqual(['payment_approved']);
      expect(testApp.pushes.tries).toHaveLength(1);
      // Another request does not try it again at once.
      await testApp.send('POST', 'push/state', { cookie: juan.cookie, body: {} });
      expect(testApp.pushes.tries).toHaveLength(1);

      await later(HOUR);
      await later(2 * HOUR);
      expect(testApp.pushes.tries).toHaveLength(3);
      testApp.pushes.reset();
      await later(3 * HOUR);
      expect(sentTo(phone)).toEqual(['Your payment was approved.']);
      await later(4 * HOUR);
      expect(testApp.pushes.taken).toHaveLength(1);
    });

    it('is given up after 24 hours', async () => {
      await on(juan);
      testApp.pushes.behave('down');
      await save(PAYMENT);
      for (let hours = 0; hours <= 26; hours += 1) {
        await later(hours * HOUR);
      }
      expect(testApp.pushes.tries.length).toBeGreaterThanOrEqual(23);
      expect(testApp.pushes.tries.length).toBeLessThanOrEqual(24);
      expect(await waiting()).toBe(0);
    });

    it('Gate news is not sent late', async () => {
      await on(juan);
      testApp.pushes.behave('down');
      const { checkIn } = await visitorAtTheGate();
      await checkIn();
      expect(testApp.pushes.tries).toHaveLength(1);
      expect(await bellOf(juan)).toEqual(['checked_in']);
      testApp.pushes.reset();
      await later(HOUR);
      expect(testApp.pushes.tries).toEqual([]);
    });

    it('sends no news of a gate from before the server was down', async () => {
      await on(maria);
      await save(paused(), maria, { at: fromNow(-3 * HOUR) });
      await sendNow();
      expect(testApp.pushes.tries).toEqual([]);
      expect(await waiting()).toBe(0);
    });

    it.each([404, 410])('Device is gone: %s', async (status) => {
      const gone = await on(juan);
      const phone = await on(juan);
      testApp.pushes.behave(status, gone);
      await post();
      expect(sentTo(phone)).toHaveLength(1);
      expect(await savedDevices(testDatabase)).toEqual([
        { accountId: juan.accountId, address: phone },
      ]);
      await later(HOUR);
      expect(sentTo(phone)).toHaveLength(1);
      expect(await waiting()).toBe(0);
    });

    it('Signed out without a connection', async () => {
      // The phone ended its own address, and our server was not told.
      const phone = await on(juan);
      testApp.pushes.behave(410, phone);
      await save(PAYMENT);
      await sendNow();
      expect(testApp.pushes.taken).toEqual([]);
      expect(await savedDevices(testDatabase)).toEqual([]);
    });

    it('Job runs twice', async () => {
      const phones = [await on(juan), await on(juan), await on(ana)];
      for (const person of [juan, ana]) {
        await save(PAYMENT, person);
      }
      await Promise.all([sendNow(), sendNow(), sendNow()]);
      expect(phones.map((phone) => sentTo(phone).length)).toEqual([1, 1, 1]);
    });

    it('One of two devices failed', async () => {
      const phone = await on(juan);
      const computer = await on(juan);
      testApp.pushes.behave(503, computer);
      await payment('approve');
      testApp.pushes.behave(201, computer);
      await later(HOUR);
      await later(2 * HOUR);
      expect(sentTo(phone)).toEqual(['Your payment was approved.']);
      expect(sentTo(computer)).toEqual(['Your payment was approved.']);
      expect(testApp.pushes.tries).toEqual(expect.arrayContaining([phone, computer, computer]));
      expect(testApp.pushes.tries).toHaveLength(3);
    });

    it.each([400, 401, 403, 413])('Answer that will not change: %s', async (status) => {
      const phone = await on(juan);
      testApp.pushes.behave(status);
      await save(PAYMENT);
      await sendNow();
      await later(HOUR);
      expect(testApp.pushes.tries).toEqual([phone]);
      expect(await savedDevices(testDatabase)).toHaveLength(1);
      const line = testApp.logged.find((written) => written.includes('push_refused')) ?? '';
      expect(line).toContain(String(status));
      expect(line).not.toContain(phone);
    });

    it('Carrying service redirects', async () => {
      const phone = await on(juan);
      testApp.pushes.behave(307);
      await save(PAYMENT);
      await sendNow();
      await later(HOUR);
      expect(testApp.pushes.tries).toEqual([phone]);
    });

    it('Too many at once', async () => {
      const phone = await on(juan);
      testApp.pushes.behave(429);
      await save(PAYMENT);
      await sendNow();
      testApp.pushes.behave(201);
      await later(HOUR);
      expect(sentTo(phone)).toEqual(['Your payment was approved.']);
    });

    it('Server stops in the middle', async () => {
      const phone = await on(juan);
      await save(PAYMENT);
      // The server saved that it started, and stopped before the answer.
      await testDatabase.across(async (tx) => {
        const [row] = await tx.select({ id: notifications.id }).from(notifications);
        const [device] = await tx.select({ id: pushDevices.id }).from(pushDevices);
        await tx.insert(pushSends).values({
          hoaId: greenfield.hoaId,
          notificationId: row?.id ?? 0,
          deviceId: device?.id ?? 0,
          startedAt: fromNow(-MINUTE),
        });
      });
      // One that is a minute old may still be running.
      await sendNow();
      expect(testApp.pushes.tries).toEqual([]);
      await later(HOUR);
      await later(2 * HOUR);
      expect(sentTo(phone)).toEqual(['Your payment was approved.']);
      // The tag is what makes the phone show it once if the first try did arrive.
      expect(testApp.pushes.taken[0]?.message.tag).toBe(`payment-7-${String(greenfield.hoaId)}`);
      expect(await sends()).toMatchObject([{ ending: 'taken' }]);
    });

    it('Large post', async () => {
      const phone = await on(juan);
      const held = new AbortController();
      testApp.pushes.behave(once(held.signal, 'abort'));
      // The carrying service holds its answer back, and the post is saved all the same.
      const made = await testApp.send('POST', 'announcements', {
        cookie: maria.cookie,
        body: formOf(postFields({ title: 'No water on Saturday' })),
        untilPushed: false,
      });
      expect(made.status).toBe(201);
      const { body } = await testApp.send('GET', 'notifications', {
        cookie: juan.cookie,
        untilPushed: false,
      });
      expect(body).toMatchObject({ items: [{ kind: 'announcement' }] });
      expect(sentTo(phone)).toEqual([]);
      held.abort();
      await expect.poll(() => sentTo(phone)).toEqual(['No water on Saturday']);
      // The phone has it before the server has written that down. This waits for that too, or
      // the next test would empty the tables in the middle of it.
      await testApp.send('GET', 'notifications', { cookie: juan.cookie });
    });

    it('goes through more rows than one look takes, news of a gate first', async () => {
      const juans = await on(juan);
      const marias = await on(maria);
      await testDatabase.across((tx) =>
        tx.insert(notifications).values(
          Array.from({ length: 100 }, () => ({
            hoaId: greenfield.hoaId,
            accountId: juan.accountId,
            news: PAYMENT,
          })),
        ),
      );
      await save(paused(), maria);
      await sendNow();
      expect(sentTo(juans)).toHaveLength(100);
      expect(testApp.pushes.tries.slice(0, 4)).toContain(marias);
      expect(await waiting()).toBe(0);
    });
  });

  describe('phone notifications as a feature of an HOA', () => {
    it('Turned off with devices on', async () => {
      const phone = await on(juan);
      await on(juan);
      await on(rico);
      await on(liza);
      const { body } = await testApp.send('GET', `hoas/${String(greenfield.hoaId)}/features`, sam);
      // People and not devices, and nobody of another HOA.
      expect(JSON.stringify(body)).toContain(
        JSON.stringify({ what: 'people_with_notifications', count: 2 }),
      );
      expect((await turn(false)).status).toBeLessThan(300);
      await post();
      expect(sentTo(phone)).toEqual([]);
      expect(await waiting()).toBe(0);
      expect(await savedDevices(testDatabase)).toHaveLength(4);
    });

    it('Turned on again', async () => {
      const phone = await on(juan);
      await testApp.send('PUT', 'push/groups/visitors', {
        cookie: juan.cookie,
        body: { isOn: false },
      });
      testApp.pushes.behave('down');
      await post({ title: 'Before' });
      testApp.pushes.reset();
      await turn(false);
      await post({ title: 'While it was off' });
      await turn(true);
      await later(HOUR);
      expect(sentTo(phone)).toEqual([]);
      await post({ title: 'After' });
      expect(sentTo(phone)).toEqual(['After']);
      const { body } = await testApp.send('POST', 'push/state', {
        cookie: juan.cookie,
        body: { address: phone },
      });
      expect(body).toMatchObject({
        isThisOn: true,
        groups: [{ group: 'visitors', isOn: false }, { isOn: true }, { isOn: true }],
      });
    });

    it('Admin looks for who has it on', async () => {
      const before = await views();
      const phone = await on(juan);
      await testApp.send('PUT', 'push/groups/visitors', {
        cookie: juan.cookie,
        body: { isOn: false },
      });
      await testApp.send('POST', 'push/device/off', {
        cookie: juan.cookie,
        body: { address: phone },
      });
      await on(juan);
      expect(await views()).toEqual(before);
      const trail = await testDatabase.across((tx) => tx.select().from(auditEntries));
      expect(trail).toEqual([]);
    });
  });

  it('Notification in the logs', async () => {
    const device = newDevice();
    await turnOn(testApp, juan, device);
    await post({ title: 'No water on Saturday' });
    testApp.pushes.behave('down');
    await save(PAYMENT);
    await sendNow();
    testApp.pushes.behave(403);
    await later(HOUR);
    await testApp.send('PUT', 'push/groups/payments', {
      cookie: juan.cookie,
      body: { isOn: false },
    });
    await save(PAYMENT);
    await sendNow();

    const lines = testApp.logged.filter((line) => line.includes('push_'));
    for (const name of [
      'push_device_on',
      'push_sent',
      'push_later',
      'push_refused',
      'push_skipped',
    ]) {
      expect(lines.some((line) => line.includes(name))).toBe(true);
    }
    const all = testApp.logged.join('\n');
    for (const secret of [device.address, device.p256dh, device.auth, 'No water', 'was approved']) {
      expect(all).not.toContain(secret);
    }
  });

  /** Everything an admin and a Product Owner can open about Juan. */
  const views = async () => {
    const member = String(await membershipIdOf(testDatabase, juan.accountId));
    const hoa = String(greenfield.hoaId);
    const answers = [
      await testApp.send('GET', `members/${member}`, maria),
      await testApp.send('GET', 'audit-trail', maria),
      await testApp.send('GET', `hoas/${hoa}`, sam),
    ];
    return answers.map(({ status, body }) => ({ status, body }));
  };
});
