import { asc, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createHoa, signedInAs, type TestHoa } from '../../test/hoas.js';
import { type Answer, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { accounts, auditEntries, lots } from '../auth/auth.schema.js';
import { lotPassLimits, passes, visits } from './gate-pass.schema.js';

interface Person {
  readonly accountId: number;
  readonly cookie: string;
}

const HOUR = 60 * 60 * 1000;

const testDatabase = openTestDatabase();

/** This long from now, as a clock in Manila shows it. */
const inManila = (fromNow: number): string =>
  new Date(Date.now() + fromNow + 8 * HOUR).toISOString().slice(0, 16);
/** The moment of a time on that clock. */
const at = (clockTime: string): Date => new Date(`${clockTime}:00+08:00`);
const guest = (changes: object = {}) => ({
  visitorName: 'Ana Cruz',
  type: 'guest',
  note: 'Birthday visit',
  people: 3,
  multiDay: false,
  startsAt: inManila(2 * HOUR),
  endsAt: inManila(7 * HOUR),
  ...changes,
});
const idOf = ({ body }: Answer): number => z.object({ id: z.number() }).parse(body).id;
const stored = async (passId: number) => {
  const [pass] = await testDatabase.across((tx) =>
    tx.select().from(passes).where(eq(passes.id, passId)),
  );
  return pass;
};
/** Lets the pass have started an hour ago. */
const start = (passId: number) =>
  testDatabase.across((tx) =>
    tx
      .update(passes)
      .set({ startsAt: sql`date_trunc('minute', now()) - interval '1 hour'` })
      .where(eq(passes.id, passId)),
  );
const end = (passId: number) =>
  testDatabase.across((tx) =>
    tx
      .update(passes)
      .set({
        startsAt: sql`now() - interval '2 hours'`,
        endsAt: sql`now() - interval '1 second'`,
      })
      .where(eq(passes.id, passId)),
  );
const trail = () =>
  testDatabase.across((tx) =>
    tx
      .select({
        actor: auditEntries.actorAccountId,
        action: auditEntries.action,
        targetType: auditEntries.targetType,
        targetId: auditEntries.targetId,
        details: auditEntries.details,
      })
      .from(auditEntries)
      .orderBy(asc(auditEntries.id)),
  );

/** The passes spec, "Change or cancel a pass" and "Active pass limit". */
describe('passes after they were made', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let lot14: number;
  let lot15: number;
  let juan: Person;
  /** In the same lot as Juan. */
  let anna: Person;
  let pedro: Person;
  let maria: Person;
  let guard: Person;
  /** The admin of another HOA. */
  let liza: Person;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    greenfield = await createHoa(testDatabase, 'Greenfield Village', ['Lot 14', 'Lot 15']);
    [lot14 = 0, lot15 = 0] = greenfield.lotIds;
    const { hoaId } = greenfield;
    const riverside = await createHoa(testDatabase, 'Riverside Homes', ['Lot 1']);
    const signIn = (person: Parameters<typeof signedInAs>[2]) =>
      signedInAs(testDatabase, testApp.auth, person);
    juan = await signIn({ name: 'Juan Cruz', role: 'hoa_member', hoaId, lotId: lot14 });
    anna = await signIn({ name: 'Anna Cruz', role: 'hoa_member', hoaId, lotId: lot14 });
    pedro = await signIn({ name: 'Pedro Reyes', role: 'hoa_member', hoaId, lotId: lot15 });
    maria = await signIn({ name: 'Maria Lim', role: 'hoa_admin', hoaId });
    guard = await signIn({ name: 'Rico Santos', role: 'security', hoaId });
    liza = await signIn({ name: 'Liza Tan', role: 'hoa_admin', hoaId: riverside.hoaId });
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  const get = (path: string, { cookie }: Person) => testApp.send('GET', path, { cookie });
  const create = (body: object = guest(), { cookie }: Person = juan, lotId = lot14) =>
    testApp.send('POST', `lots/${String(lotId)}/passes`, { cookie, body });
  const change = (passId: number, body: object, { cookie }: Person = juan) =>
    testApp.send('PATCH', `passes/${String(passId)}`, { cookie, body });
  const cancel = (passId: number, { cookie }: Person = juan) =>
    testApp.send('POST', `passes/${String(passId)}/cancel`, { cookie });
  const setLimit = (activePasses: unknown, { cookie }: Person = maria, lotId = lot14) =>
    testApp.send('PUT', `lots/${String(lotId)}/pass-limit`, { cookie, body: { activePasses } });
  /** What the gate will save when it lets the visitor in. */
  const checkIn = (passId: number) =>
    testDatabase.across((tx) =>
      tx
        .insert(visits)
        .values({ hoaId: greenfield.hoaId, passId, day: '2026-12-29', status: 'in' }),
    );
  /** Active passes of one person, without a request for each. */
  const giveActive = async (count: number, { accountId }: Person = juan, lotId = lot14) => {
    const startsAt = new Date(Date.now() + HOUR);
    await testDatabase.across((tx) =>
      tx.insert(passes).values(
        Array.from({ length: count }, () => ({
          hoaId: greenfield.hoaId,
          lotId,
          createdByAccountId: accountId,
          visitorName: 'Visitor',
          type: 'guest' as const,
          people: 1,
          startsAt,
          endsAt: new Date(startsAt.getTime() + HOUR),
          multiDay: false,
          status: 'active' as const,
          codeSeed: 'seed',
          linkTokenHash: crypto.randomUUID(),
          backupCodeHash: crypto.randomUUID(),
        })),
      ),
    );
  };

  describe('changing one', () => {
    it('changes the times, the number of people and the note', async () => {
      const passId = idOf(await create());
      const startsAt = inManila(5 * HOUR);
      const endsAt = inManila(9 * HOUR);

      expect((await change(passId, { startsAt, endsAt, people: 5, note: ' Dinner ' })).status).toBe(
        204,
      );
      expect(await stored(passId)).toMatchObject({
        startsAt: at(startsAt),
        endsAt: at(endsAt),
        people: 5,
        note: 'Dinner',
        status: 'active',
        visitorName: 'Ana Cruz',
      });
    });

    it('keeps what is left out, and the codes', async () => {
      const passId = idOf(await create());
      const before = await stored(passId);

      expect((await change(passId, { note: '' })).status).toBe(204);
      expect(await stored(passId)).toEqual({
        ...before,
        note: null,
        updatedAt: expect.any(Date),
      });
    });

    it('lets a pass that has started end later, but not in the past', async () => {
      const passId = idOf(await create());
      await start(passId);
      const endsAt = inManila(10 * HOUR);

      expect((await change(passId, { endsAt })).status).toBe(204);
      expect(await stored(passId)).toMatchObject({ endsAt: at(endsAt) });
      expect(await change(passId, { endsAt: inManila(-HOUR / 2) })).toMatchObject({
        status: 400,
        body: { fields: [{ field: 'endsAt', message: 'Pick an end that has not passed yet.' }] },
      });
    });

    it.each([
      ['a start in the past', { startsAt: inManila(-HOUR) }, 'startsAt'],
      ['an end before the start', { endsAt: inManila(HOUR) }, 'endsAt'],
      ['one visit of more than 24 hours', { endsAt: inManila(27 * HOUR) }, 'endsAt'],
      ['no people', { people: 0 }, 'people'],
      ['21 people', { people: 21 }, 'people'],
      ['a long note', { note: 'a'.repeat(201) }, 'note'],
    ])('refuses %s', async (_what, body, field) => {
      const passId = idOf(await create());
      const before = await stored(passId);

      expect(await change(passId, body)).toMatchObject({
        status: 400,
        body: { fields: [{ field }] },
      });
      expect(await stored(passId)).toEqual(before);
    });

    it('takes no other details, such as the visitor, the type or the lot', async () => {
      const passId = idOf(await create());

      for (const body of [{ visitorName: 'Ben' }, { type: 'service' }, { lotId: lot15 }]) {
        expect((await change(passId, body)).status).toBe(400);
      }
    });

    it('lets an admin change the pass of a member', async () => {
      const passId = idOf(await create());

      expect((await change(passId, { people: 4 }, maria)).status).toBe(204);
      expect(await stored(passId)).toMatchObject({ people: 4 });
    });

    it('lets a changed construction pass wait for approval again, unless an admin changed it', async () => {
      const passId = idOf(await create(guest({ type: 'construction' })));
      const approve = () =>
        testApp.send('POST', `passes/${String(passId)}/approve`, { cookie: maria.cookie });
      await approve();

      await change(passId, { people: 4, note: 'Two vans' });
      expect(await stored(passId)).toMatchObject({ status: 'active', people: 4 });
      await change(passId, { endsAt: inManila(9 * HOUR) }, maria);
      expect(await stored(passId)).toMatchObject({ status: 'active' });
      expect((await get(`passes/${String(passId)}`, juan)).body).toMatchObject({
        isApproved: true,
      });

      expect((await change(passId, { endsAt: inManila(10 * HOUR) })).status).toBe(204);
      expect(await stored(passId)).toMatchObject({
        status: 'waiting_approval',
        reviewedByAccountId: null,
        reviewedAt: null,
      });
      expect((await approve()).status).toBe(204);
      expect(await stored(passId)).toMatchObject({ status: 'active' });
    });
  });

  describe('after check-in', () => {
    it('raises the number of people, for the next scan', async () => {
      const passId = idOf(await create());
      await checkIn(passId);

      expect((await change(passId, { people: 4 })).status).toBe(204);
      expect(await stored(passId)).toMatchObject({ people: 4 });
      expect((await get(`passes/${String(passId)}`, juan)).body).toMatchObject({
        changes: 'people',
      });
    });

    it('refuses fewer people, other times, another note and cancelling, also to an admin', async () => {
      const passId = idOf(await create());
      await checkIn(passId);
      const before = await stored(passId);

      expect(await change(passId, { people: 2 })).toMatchObject({
        status: 400,
        body: { fields: [{ field: 'people' }] },
      });
      for (const person of [juan, maria]) {
        for (const body of [{ endsAt: inManila(8 * HOUR) }, { note: 'Dinner' }]) {
          expect(await change(passId, { people: 4, ...body }, person)).toMatchObject({
            status: 409,
            body: { code: 'pass_checked_in' },
          });
        }
        expect((await cancel(passId, person)).status).toBe(409);
      }
      expect(await stored(passId)).toEqual(before);
    });
  });

  describe('cancelling one', () => {
    it('ends it, with its code', async () => {
      const passId = idOf(await create());

      expect((await cancel(passId)).status).toBe(204);
      expect((await get(`passes/${String(passId)}`, juan)).body).toMatchObject({
        status: 'cancelled',
        changes: 'none',
        backupCode: null,
      });
      // Only what admins do is in the trail.
      expect(await trail()).toEqual([]);
    });

    it('lets an admin cancel any pass of the HOA, for the audit trail without the visitor', async () => {
      const passId = idOf(await create());

      expect((await cancel(passId, maria)).status).toBe(204);
      expect(await stored(passId)).toMatchObject({ status: 'cancelled' });
      expect(await trail()).toEqual([
        {
          actor: maria.accountId,
          action: 'pass_cancelled',
          targetType: 'lot',
          targetId: lot14,
          details: { passId, type: 'guest' },
        },
      ]);
    });

    it('refuses to change or cancel one that can’t be used any more', async () => {
      const cancelled = idOf(await create());
      await cancel(cancelled);
      const ended = idOf(await create());
      await end(ended);

      for (const passId of [cancelled, ended]) {
        expect(await cancel(passId)).toMatchObject({ status: 409, body: { code: 'pass_closed' } });
        expect((await change(passId, { people: 4 })).status).toBe(409);
      }
    });
  });

  it('refuses anyone but the person who made it and the admins of the HOA', async () => {
    const passId = idOf(await create());
    const before = await stored(passId);

    // Another lot and another HOA do not even hear that there is such a pass.
    for (const [person, status] of [
      [pedro, 404],
      [liza, 404],
      [anna, 403],
      [guard, 403],
    ] as const) {
      expect((await cancel(passId, person)).status).toBe(status);
      expect((await change(passId, { people: 9 }, person)).status).toBe(status);
    }
    expect((await get(`passes/${String(passId)}`, liza)).status).toBe(404);
    expect((await get(`passes/${String(passId)}`, anna)).body).toMatchObject({ changes: 'none' });
    expect(await stored(passId)).toEqual(before);
  });

  describe('the active pass limit', () => {
    it('refuses the 21st pass, and says how many are active', async () => {
      await giveActive(19);
      expect((await create()).status).toBe(201);

      expect(await create()).toMatchObject({
        status: 409,
        body: {
          code: 'too_many_active_passes',
          message: expect.stringContaining('You have 20 active passes'),
        },
      });
      expect((await get('passes', juan)).body).toMatchObject({ activeCount: 20, activeLimit: 20 });
    });

    it('has room again when one is cancelled, ends or was not approved in time', async () => {
      await giveActive(19);
      const passId = idOf(await create());
      await cancel(passId);
      const next = await create();
      expect(next.status).toBe(201);

      await end(idOf(next));
      const waiting = await create(guest({ type: 'construction' }));
      expect(waiting.status).toBe(201);
      expect((await create()).status).toBe(409);

      await start(idOf(waiting));
      expect((await create()).status).toBe(201);
    });

    it('takes one of two passes sent at once for the last place', async () => {
      await giveActive(19);
      const answers = await Promise.all([create(), create()]);

      expect(answers.map(({ status }) => status).toSorted((a, b) => a - b)).toEqual([201, 409]);
    });

    it('counts for each member, and not for an admin', async () => {
      await giveActive(20);
      await giveActive(20, maria);

      expect((await create(guest(), anna)).status).toBe(201);
      expect((await create(guest(), maria)).status).toBe(201);
    });

    it('is raised by an admin for one lot, in the audit trail', async () => {
      await giveActive(20);
      await giveActive(20, pedro, lot15);

      expect((await setLimit(60)).status).toBe(204);
      // Saving the same again is no change.
      expect((await setLimit(60)).status).toBe(204);
      expect((await create()).status).toBe(201);
      expect((await get('passes', juan)).body).toMatchObject({ activeCount: 21, activeLimit: 60 });
      expect((await create(guest(), pedro, lot15)).status).toBe(409);
      expect(await trail()).toEqual([
        {
          actor: maria.accountId,
          action: 'pass_limit_changed',
          targetType: 'lot',
          targetId: lot14,
          details: { from: 20, to: 60 },
        },
      ]);
    });

    it.each([19, 501, 20.5, '60'])('refuses a limit of %s', async (limit) => {
      expect(await setLimit(limit)).toMatchObject({
        status: 400,
        body: { fields: [{ field: 'activePasses', message: 'Enter a number from 20 to 500.' }] },
      });
    });

    it('refuses a member, a guard and an admin of another HOA', async () => {
      expect((await setLimit(60, juan)).status).toBe(403);
      expect((await setLimit(60, guard)).status).toBe(403);
      expect((await setLimit(60, liza)).status).toBe(404);
      expect(await testDatabase.across((tx) => tx.select().from(lotPassLimits))).toEqual([]);
    });

    it('does not keep a lot from being removed', async () => {
      await setLimit(60, maria, lot14);
      const { hoaId } = greenfield;
      const [spare] = await testDatabase.across((tx) =>
        tx.insert(lots).values({ hoaId, name: 'Lot 99' }).returning({ id: lots.id }),
      );
      const lotId = spare?.id ?? 0;
      await setLimit(60, maria, lotId);

      const { status } = await testApp.send('DELETE', `lots/${String(lotId)}`, {
        cookie: maria.cookie,
      });
      expect(status).toBe(204);
    });
  });

  describe('the passes of a lot, for an admin', () => {
    it('has each with who made it, but never a code', async () => {
      const passId = idOf(await create());
      await create(guest({ visitorName: 'Someone else' }), pedro, lot15);
      await cancel(idOf(await create(guest({ visitorName: 'Cancelled' }))));
      await setLimit(60);

      expect((await get(`lots/${String(lot14)}/passes`, maria)).body).toEqual({
        lot: { id: lot14, name: 'Lot 14' },
        timeZone: 'Asia/Manila',
        needsApproval: ['construction', 'staff'],
        activeLimit: 60,
        total: 1,
        items: [
          expect.objectContaining({ id: passId, visitorName: 'Ana Cruz', createdBy: 'Juan Cruz' }),
        ],
      });
      expect((await get(`lots/${String(lot14)}/passes?group=history`, maria)).body).toMatchObject({
        items: [{ visitorName: 'Cancelled', status: 'cancelled' }],
      });
      expect((await get(`passes/${String(passId)}`, maria)).body).toMatchObject({
        lotId: lot14,
        isApproved: false,
        createdBy: { name: 'Juan Cruz' },
        changes: 'all',
        backupCode: null,
      });
      expect((await get(`passes/${String(passId)}`, juan)).body).toMatchObject({
        createdBy: null,
        changes: 'all',
        backupCode: expect.any(String),
      });
    });

    it('has no name of someone whose details were erased', async () => {
      await create();
      await testDatabase.across((tx) =>
        tx.update(accounts).set({ erasedAt: new Date() }).where(eq(accounts.id, juan.accountId)),
      );

      expect((await get(`lots/${String(lot14)}/passes`, maria)).body).toMatchObject({
        items: [{ createdBy: null }],
      });
    });

    it('gives the form for that lot', async () => {
      expect((await get(`lots/${String(lot15)}/pass-form`, maria)).body).toMatchObject({
        lot: { id: lot15, name: 'Lot 15' },
      });
    });

    it('is not for a member, a guard or an admin of another HOA', async () => {
      for (const path of ['passes', 'pass-form']) {
        expect((await get(`lots/${String(lot14)}/${path}`, juan)).status).toBe(403);
        expect((await get(`lots/${String(lot14)}/${path}`, guard)).status).toBe(403);
        expect((await get(`lots/${String(lot14)}/${path}`, liza)).status).toBe(404);
      }
    });
  });
});
