import { RequestMethod, type Type } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAccount, signInCookie } from '../../test/accounts.js';
import { idOf, postFields } from '../../test/announcements.js';
import { turnFeature } from '../../test/features.js';
import { formOf } from '../../test/forms.js';
import { createHoa, signedInAs, type TestHoa } from '../../test/hoas.js';
import { addCharge } from '../../test/payments.js';
import { startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { AnnouncementEmailsController } from '../announcements/announcement-emails.controller.js';
import { AnnouncementsModule } from '../announcements/announcements.module.js';
import { SupportAnnouncementsController } from '../announcements/support-announcements.controller.js';
import { type Access, ACCESS_RULE, type AccessRule, NEEDED_FEATURES } from '../auth/access.js';
import { accounts, auditEntries, hoaFeatures } from '../auth/auth.schema.js';
import {
  featuresOn,
  HOA_FEATURE_IDS,
  HOA_FEATURES,
  type HoaFeature,
} from '../auth/hoa-features.js';
import { passes, visits } from '../gate-pass/gate-pass.schema.js';
import { GatePassModule } from '../gate-pass/gate-pass.module.js';
import { SupportGateLogController } from '../gate-pass/gate-log.controller.js';
import { NotificationsController } from '../gate-pass/notifications.controller.js';
import { VisitorPassesController } from '../gate-pass/visitor-passes.controller.js';
import { WaitingCountsController } from '../gate-pass/waiting-counts.controller.js';
import { mapLots, mapVersions } from '../map/map.schema.js';
import { MapModule } from '../map/map.module.js';
import { VisitorMapController } from '../map/visitor-map.controller.js';
import { notifications } from '../notifications/notifications.schema.js';
import { monthAfter, monthOf, dayIn, daysBefore } from '../payments/hoa-calendar.js';
import { PaymentsModule } from '../payments/payments.module.js';
import { charges, duesSettings, payments } from '../payments/payments.schema.js';
import { SupportPaymentsController } from '../payments/support-payments.controller.js';
import { PushModule } from '../push/push.module.js';

interface Person {
  readonly accountId: number;
  readonly cookie: string;
}

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const ALL_ON: readonly HoaFeature[] = ['dues', 'gate_passes', 'map'];
/** What came later starts off, until a Product Owner turns it on for an HOA. */
const STARTS_OFF: readonly HoaFeature[] = ['announcements', 'phone_notifications'];
const testDatabase = openTestDatabase();

/** Routes of the modules with features that stay open, and why. */
const ALWAYS_OPEN: ReadonlySet<unknown> = new Set([
  // For Product Owners, who can help an HOA with what is off.
  SupportGateLogController,
  SupportPaymentsController,
  SupportAnnouncementsController,
  // For the link in an email, which works without signing in. It can only stop the emails of one person.
  AnnouncementEmailsController,
  // About more than one feature. They leave out what is off.
  NotificationsController,
  WaitingCountsController,
  // For visitors, who have no HOA. The services look at the pass.
  VisitorPassesController,
  VisitorMapController,
]);

const METHODS = new Map([
  [RequestMethod.GET, 'GET'],
  [RequestMethod.POST, 'POST'],
  [RequestMethod.PUT, 'PUT'],
  [RequestMethod.PATCH, 'PATCH'],
  [RequestMethod.DELETE, 'DELETE'],
] as const);

const reflector = new Reflector();

/** Every route of the modules that hold features, as Nest knows them. */
const ROUTES = [PaymentsModule, GatePassModule, MapModule, AnnouncementsModule, PushModule].flatMap(
  (module) =>
    reflector.get<Type[]>('controllers', module).flatMap((controller) => {
      const handlers = Object.values(
        Object.getOwnPropertyDescriptors(controller.prototype),
      ).flatMap(({ value }: PropertyDescriptor) => (isHandler(value) ? [value] : []));
      return handlers.map((handler) => {
        const both = [handler, controller];
        const path = [controller, handler].map((part) => reflector.get<string>('path', part));
        return {
          controller,
          method: METHODS.get(reflector.get<never>('method', handler)) ?? 'GET',
          path: path
            .join('/')
            .replaceAll(/\/+/g, '/')
            .replaceAll(/^\/|\/$/g, ''),
          rule: reflector.getAllAndOverride<AccessRule>(ACCESS_RULE, both),
          needed:
            reflector.getAllAndOverride<readonly HoaFeature[] | undefined>(NEEDED_FEATURES, both) ??
            [],
        };
      });
    }),
);

function isHandler(value: unknown): value is () => unknown {
  return typeof value === 'function' && Reflect.hasMetadata('method', value);
}

const months = async () => {
  const made = await testDatabase.across((tx) =>
    tx.select({ month: charges.month }).from(charges).orderBy(charges.month),
  );
  return made.map(({ month }) => month);
};

const offFor = (ms: number) =>
  testDatabase.across((tx) => tx.update(hoaFeatures).set({ updatedAt: new Date(Date.now() - ms) }));

/** The hoa-features spec. */
describe('the features of an HOA', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let riverside: TestHoa;
  let lotId: number;
  let sam: Person;
  let maria: Person;
  let liza: Person;
  let juan: Person;
  let rico: Person;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    testApp.emails.sent.length = 0;
    greenfield = await createHoa(testDatabase, 'Greenfield Village', ['Lot 1']);
    riverside = await createHoa(testDatabase, 'Riverside Homes', ['Lot 1']);
    [lotId = 0] = greenfield.lotIds;
    const { hoaId } = greenfield;
    const as = (person: Parameters<typeof signedInAs>[2]): Promise<Person> =>
      signedInAs(testDatabase, testApp.auth, person);
    const owner = await createAccount(testApp.auth, testDatabase.db, 'Sam Navarro');
    await testDatabase.db
      .update(accounts)
      .set({ isProductOwner: true })
      .where(eq(accounts.id, owner.accountId));
    sam = {
      accountId: owner.accountId,
      cookie: await signInCookie(testApp.auth, owner.email),
    };
    maria = await as({ name: 'Maria Lim', role: 'hoa_admin', hoaId });
    liza = await as({ name: 'Liza Tan', role: 'hoa_admin', hoaId: riverside.hoaId });
    juan = await as({ name: 'Juan Cruz', role: 'hoa_member', hoaId, lotId });
    rico = await as({ name: 'Rico Santos', role: 'security', hoaId });
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  const pathOf = (rest = '') => `hoas/${String(greenfield.hoaId)}/features${rest}`;
  const list = ({ cookie } = sam) => testApp.send('GET', pathOf(), { cookie });
  const turn = (feature: string, isOn: boolean, { cookie } = sam) =>
    testApp.send('PUT', pathOf(`/${feature}`), { cookie, body: { isOn } });
  const featuresOf = async ({ cookie }: Person) => {
    const { body } = await testApp.send('GET', 'auth/me', { cookie });
    return body;
  };
  const invite = (role: string) =>
    testApp.send('POST', 'invites', {
      cookie: maria.cookie,
      body: { email: `${role}@hoa-hub.test`, role },
    });

  const names = async () =>
    JSON.stringify((await testApp.send('GET', 'members?group=guards_and_admins', maria)).body);

  const pass = (more: Partial<typeof passes.$inferInsert> = {}) => {
    const code = String(Math.random());
    return {
      hoaId: greenfield.hoaId,
      lotId,
      createdByAccountId: juan.accountId,
      visitorName: 'Ana Cruz',
      type: 'guest' as const,
      status: 'active' as const,
      startsAt: new Date(Date.now() - HOUR),
      endsAt: new Date(Date.now() + 5 * HOUR),
      people: 1,
      multiDay: false,
      codeSeed: code,
      linkTokenHash: code,
      backupCodeHash: code,
      ...more,
    };
  };

  it('starts with the three of today, and with nothing that comes later', async () => {
    expect((await list()).body).toEqual({
      features: [
        ...ALL_ON.map((id) => ({ id, isOn: true, open: [] })),
        ...STARTS_OFF.map((id) => ({ id, isOn: false, open: [] })),
      ],
    });
    expect(featuresOn({})).toEqual(ALL_ON);
    const later = HOA_FEATURE_IDS.filter((id) => !ALL_ON.includes(id));
    expect(later).toEqual(STARTS_OFF);
    expect(later.map((id) => HOA_FEATURES[id].startsOn)).toEqual(later.map(() => false));
  });

  it('is for Product Owners only', async () => {
    for (const person of [maria, liza, juan, rico]) {
      expect((await list(person)).status).toBe(403);
      expect((await turn('map', false, person)).status).toBe(403);
      const history = await testApp.send('GET', pathOf('/history'), { cookie: person.cookie });
      expect(history.status).toBe(403);
    }
    expect((await turn('weather', false)).status).toBe(400);
    const nowhere = await testApp.send('PUT', 'hoas/999999/features/map', {
      cookie: sam.cookie,
      body: { isOn: false },
    });
    expect(nowhere.status).toBe(404);
  });

  it('says what is still open, in counts', async () => {
    const { hoaId } = greenfield;
    await testDatabase.across(async (tx) => {
      await addCharge(tx, { hoaId, lotId }, { amount: 150_000, dueOn: '2026-12-15' });
      await addCharge(tx, { hoaId, lotId }, { amount: 20_000, dueOn: '2026-12-15' });
      await tx.insert(payments).values({
        hoaId,
        lotId,
        submittedByAccountId: juan.accountId,
        amountClaimed: 150_000,
        paidOn: '2026-12-01',
        method: 'gcash',
        referenceNumber: 'SAMPLE-1',
        submissionKey: '00000000-0000-4000-8000-000000000001',
      });
      const made = await tx
        .insert(passes)
        .values([
          pass(),
          pass({ endsAt: new Date(Date.now() - 1000) }),
          pass({ status: 'cancelled' }),
          pass({
            type: 'construction',
            status: 'waiting_approval',
            startsAt: new Date(Date.now() + HOUR),
          }),
        ])
        .returning({ id: passes.id });
      await tx
        .insert(visits)
        .values({ hoaId, passId: made[0]?.id ?? 0, status: 'in', day: '2026-12-15' });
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
      await tx.insert(mapLots).values({
        hoaId,
        versionId: version?.id ?? 0,
        lotId,
        lotName: 'Lot 1',
        shape: { type: 'Point', coordinates: [120.737, 15.205] },
      });
    });

    expect((await list()).body).toEqual({
      features: [
        {
          id: 'dues',
          isOn: true,
          open: [
            { what: 'unpaid_bills', count: 2 },
            { what: 'payments_to_review', count: 1 },
          ],
        },
        {
          id: 'gate_passes',
          isOn: true,
          open: [
            { what: 'active_passes', count: 1 },
            { what: 'passes_to_approve', count: 1 },
            { what: 'visitors_inside', count: 1 },
          ],
        },
        { id: 'map', isOn: true, open: [{ what: 'lots_on_map', count: 1 }] },
        { id: 'announcements', isOn: false, open: [] },
        { id: 'phone_notifications', isOn: false, open: [] },
      ],
    });
  });

  it('says how many announcements are showing before they are turned off', async () => {
    await turn('announcements', true);
    const send = (more: Parameters<typeof postFields>[0]) =>
      testApp.send('POST', 'announcements', {
        cookie: maria.cookie,
        body: formOf(postFields(more)),
      });
    await send({ title: 'Showing' });
    await send({ title: 'Also showing', audience: 'residents', endsOn: '2999-12-31' });
    const ended = await send({ title: 'Ended by hand' });
    await testApp.send('POST', `announcements/${String(idOf(ended.body))}/end`, maria);

    const { body } = await list();

    expect(body).toMatchObject({
      features: [
        {},
        {},
        {},
        { id: 'announcements', isOn: true, open: [{ what: 'posts_showing', count: 2 }] },
        {},
      ],
    });
  });

  it('tells the people of the HOA only what is on', async () => {
    expect(await featuresOf(juan)).toMatchObject({ membership: { features: ALL_ON } });
    await turn('dues', false);
    expect(await featuresOf(juan)).toMatchObject({
      membership: { features: ['gate_passes', 'map'] },
    });
    const { body } = await testApp.send('GET', `hoas/${String(greenfield.hoaId)}`, sam);
    expect(body).toMatchObject({ features: ['gate_passes', 'map'] });
  });

  it('has a feature on every route of the modules with features, or a reason', () => {
    const forgotten = ROUTES.filter(
      ({ controller, needed }) => needed.length === 0 && !ALWAYS_OPEN.has(controller),
    );
    expect(forgotten).toEqual([]);
    expect(ROUTES.length).toBeGreaterThan(50);
  });

  it.each([...ALL_ON, ...STARTS_OFF])(
    'refuses every route of %s while it is off, in this HOA only',
    async (id) => {
      if (STARTS_OFF.includes(id)) {
        await turn(id, true);
        await turnFeature(testDatabase, riverside.hoaId, id, true);
      }
      await turn(id, false);
      const people = new Map<Access, Person>([
        ['hoa_admin', maria],
        ['hoa_member', juan],
        ['security', rico],
        ['signed_in', juan],
      ]);
      const answers = new Set<string>();
      for (const { method, path, rule, needed } of ROUTES) {
        if (!needed.some((feature) => feature === id)) {
          continue;
        }
        const someone = rule === 'public' ? undefined : rule.find((who) => people.has(who));
        const { cookie } = people.get(someone ?? 'signed_in') ?? juan;
        const at = path.replaceAll(/:\w+/g, '1');
        const { status, body } = await testApp.send(method, at, {
          cookie,
          ...(method === 'GET' ? {} : { body: {} }),
        });
        answers.add(`${String(status)} ${JSON.stringify(body)}`);
      }
      expect([...answers]).toEqual([
        `404 ${JSON.stringify({ code: 'feature_off', message: 'Not found.' })}`,
      ]);

      const elsewhere: Record<HoaFeature, readonly ['GET' | 'POST', string]> = {
        dues: ['GET', 'dues-settings'],
        gate_passes: ['GET', 'pass-settings'],
        map: ['GET', `hoas/${String(riverside.hoaId)}/map`],
        announcements: ['GET', 'announcements'],
        phone_notifications: ['POST', 'push/state'],
      };
      const [method, at] = elsewhere[id];
      const open = await testApp.send(method, at, {
        cookie: liza.cookie,
        ...(method === 'GET' ? {} : { body: {} }),
      });
      expect(open.status).toBe(200);
    },
  );

  it('has everything again when it is turned on', async () => {
    await testDatabase.across((tx) => tx.insert(passes).values(pass()));
    const before = await testApp.send('GET', 'passes?group=active', juan);
    expect(before.status).toBe(200);
    await turn('gate_passes', false);
    await turn('gate_passes', true);
    expect(await testApp.send('GET', 'passes?group=active', juan)).toEqual(before);
  });

  it('keeps who changed what, and not in the trail of the HOA', async () => {
    await turn('map', false);
    await turn('map', false);
    await turn('map', true);
    const { body } = await testApp.send('GET', pathOf('/history'), sam);
    expect(body).toMatchObject({
      total: 2,
      items: [
        { feature: 'map', isOn: true, actorName: 'Sam Navarro' },
        { feature: 'map', isOn: false, actorName: 'Sam Navarro' },
      ],
    });
    const other = await testApp.send(
      'GET',
      `hoas/${String(riverside.hoaId)}/features/history`,
      sam,
    );
    expect(other.body).toEqual({ items: [], total: 0 });

    const trail = await testApp.send('GET', 'audit-trail', maria);
    expect(JSON.stringify(trail.body)).not.toContain('feature');
    const saved = await testDatabase.across((tx) => tx.select().from(auditEntries));
    expect(saved.map(({ hoaId }) => hoaId)).toEqual([null, null]);
  });

  it('leaves the numbers and the news of what is off out', async () => {
    const { hoaId } = greenfield;
    await testDatabase.across(async (tx) => {
      const [waiting] = await tx
        .insert(passes)
        .values(
          pass({
            type: 'construction',
            status: 'waiting_approval',
            startsAt: new Date(Date.now() + HOUR),
          }),
        )
        .returning({ id: passes.id });
      await tx.insert(notifications).values([
        {
          hoaId,
          accountId: juan.accountId,
          news: { kind: 'pass_approved', passId: waiting?.id ?? 0 },
        },
        {
          hoaId,
          accountId: juan.accountId,
          news: { kind: 'refund_recorded', amount: 100, currency: 'PHP' },
        },
      ]);
    });
    const newsOf = async () => {
      const { body } = await testApp.send('GET', 'notifications', juan);
      const count = await testApp.send('GET', 'notifications/new-count', juan);
      return { body, count: count.body };
    };
    const all = await newsOf();
    expect(all.body).toMatchObject({ total: 2 });

    await turn('gate_passes', false);
    expect((await testApp.send('GET', 'waiting-counts', maria)).body).toMatchObject({ passes: 0 });
    const money = await newsOf();
    expect(money.body).toMatchObject({ total: 1, items: [{ kind: 'refund_recorded' }] });
    expect(money.count).not.toEqual(all.count);

    await turn('dues', false);
    expect((await newsOf()).body).toMatchObject({ total: 0, items: [] });
  });

  it('lets an HOA Admin invite another one, and no guard, while passes are off', async () => {
    await turn('gate_passes', false);
    expect(await invite('security')).toMatchObject({
      status: 400,
      body: { fields: [{ field: 'role' }] },
    });
    expect((await invite('hoa_admin')).status).toBe(204);

    expect(await names()).not.toContain('Rico Santos');
    await turn('gate_passes', true);
    expect(await names()).toContain('Rico Santos');
  });

  it('tells nobody about a pass that was not approved in time while passes are off', async () => {
    await testDatabase.across((tx) =>
      tx.insert(passes).values(pass({ type: 'construction', status: 'waiting_approval' })),
    );
    await turn('gate_passes', false);
    await testApp.closeLateApprovals(new Date());
    const [saved] = await testDatabase.across((tx) => tx.select().from(passes));
    expect(saved?.status).toBe('not_approved');
    expect(await testDatabase.across((tx) => tx.select().from(notifications))).toEqual([]);
  });

  describe('dues that are off', () => {
    const thisMonth = monthOf(dayIn('Asia/Manila', new Date()));
    const lastMonth = monthOf(daysBefore(thisMonth, 1));
    const setUp = () =>
      testDatabase.across(async (tx) => {
        await tx.insert(duesSettings).values({
          hoaId: greenfield.hoaId,
          monthlyAmount: 150_000,
          billedThrough: lastMonth,
        });
        await tx.execute(`UPDATE lots SET created_at = '2020-01-01'`);
      });

    it('bills no month that began while they were off, and the next one as usual', async () => {
      await setUp();
      await turn('dues', false);
      await offFor(40 * DAY);
      await testApp.runBilling(new Date());
      expect(await months()).toEqual([]);

      await turn('dues', true);
      await testApp.runBilling(new Date());
      expect(await months()).toEqual([]);

      const nextMonth = monthAfter(thisMonth);
      await testApp.runBilling(new Date(`${nextMonth}T09:00:00+08:00`));
      expect(await months()).toEqual([nextMonth]);
    });

    it('still bills this month when they were off for a moment', async () => {
      await setUp();
      await turn('dues', false);
      await turn('dues', true);
      await testApp.runBilling(new Date());
      expect(await months()).toEqual([thisMonth]);
    });

    it('sends no reminder', async () => {
      await setUp();
      await testDatabase.across((tx) =>
        addCharge(
          tx,
          { hoaId: greenfield.hoaId, lotId },
          { amount: 150_000, dueOn: daysBefore(thisMonth, 10) },
        ),
      );
      await turn('dues', false);
      testApp.emails.sent.length = 0;
      const morning = new Date(`${monthAfter(thisMonth)}T10:00:00+08:00`);
      await testApp.runBilling(morning);
      const toJuan = () => testApp.emails.sent.filter(({ to }) => to.startsWith('juan'));
      expect(toJuan()).toEqual([]);

      await turn('dues', true);
      await testApp.runBilling(morning);
      expect(toJuan()).toHaveLength(1);
    });
  });
});
