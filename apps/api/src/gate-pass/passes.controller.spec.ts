import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createHoa, requestedBy, signedInAs, type TestHoa } from '../../test/hoas.js';
import { signInCookie, TEST_PASSWORD } from '../../test/accounts.js';
import { type Answer, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { memberships } from '../auth/auth.schema.js';
import { duesSettings } from '../payments/payments.schema.js';
import { passes } from './gate-pass.schema.js';
import { statusAt } from './pass-status.js';

interface Person {
  readonly accountId: number;
  readonly email: string;
  readonly cookie: string;
}

const HOUR = 60 * 60 * 1000;
const MINUTE = 60 * 1000;

const testDatabase = openTestDatabase();

const idOf = ({ body }: Answer): number => z.object({ id: z.number() }).parse(body).id;
const listOf = ({ body }: Answer) =>
  z
    .object({
      items: z.array(z.object({ id: z.number(), visitorName: z.string(), status: z.string() })),
      total: z.number(),
    })
    .parse(body);
const namesOf = (answer: Answer): string[] =>
  listOf(answer).items.map(({ visitorName }) => visitorName);

/** This long from now, as a clock in Manila shows it. Manila is 8 hours ahead all year. */
const inManila = (fromNow: number): string =>
  new Date(Date.now() + fromNow + 8 * HOUR).toISOString().slice(0, 16);

/** What the server answers about one wrong field. */
const problem = (field: string, message: string) => ({
  status: 400,
  body: { fields: [{ field, message }] },
});

const guest = (changes: object = {}) => ({
  visitorName: 'Ana Cruz',
  type: 'guest',
  people: 3,
  multiDay: false,
  startsAt: inManila(HOUR),
  endsAt: inManila(7 * HOUR),
  ...changes,
});

const stored = () => testDatabase.across((tx) => tx.select().from(passes));
/** Moves a pass in time, as if it was made that long ago. */
const shift = (passId: number, by: number) =>
  testDatabase.across((tx) => {
    const interval = sql`make_interval(secs => ${by / 1000})`;
    return tx
      .update(passes)
      .set({
        startsAt: sql`${passes.startsAt} + ${interval}`,
        endsAt: sql`${passes.endsAt} + ${interval}`,
      })
      .where(eq(passes.id, passId));
  });

/** The passes spec, "Create a pass", and what members see of their passes. */
describe('visitor passes', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let lot14: number;
  let lot15: number;
  let juan: Person;
  let maria: Person;
  let guard: Person;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    greenfield = await createHoa(testDatabase, 'Greenfield Village', ['Lot 14', 'Lot 15']);
    [lot14 = 0, lot15 = 0] = greenfield.lotIds;
    const { hoaId } = greenfield;
    juan = await member('Juan Cruz', lot14);
    maria = await signedInAs(testDatabase, testApp.auth, {
      name: 'Maria Lim',
      role: 'hoa_admin',
      hoaId,
    });
    guard = await signedInAs(testDatabase, testApp.auth, {
      name: 'Rico Santos',
      role: 'security',
      hoaId,
    });
    testApp.logged.length = 0;
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  const member = (name: string, lotId: number, { hoaId } = greenfield): Promise<Person> =>
    signedInAs(testDatabase, testApp.auth, { name, role: 'hoa_member', hoaId, lotId });
  const get = (path: string, { cookie }: Pick<Person, 'cookie'>) =>
    testApp.send('GET', path, { cookie });
  const create = (body: object, { cookie }: Pick<Person, 'cookie'> = juan, lotId = lot14) =>
    testApp.send('POST', `lots/${String(lotId)}/passes`, { cookie, body });

  describe('creating one', () => {
    it('makes a guest pass for the lot of the member, valid at once', async () => {
      const startsAt = inManila(HOUR);
      const answer = await create(
        guest({ startsAt, note: ' Birthday visit ', plateNumber: 'abc-1 234' }),
      );

      expect(answer.status).toBe(201);
      expect(await stored()).toMatchObject([
        {
          id: idOf(answer),
          hoaId: greenfield.hoaId,
          lotId: lot14,
          createdByAccountId: juan.accountId,
          visitorName: 'Ana Cruz',
          type: 'guest',
          note: 'Birthday visit',
          people: 3,
          plateNumber: 'ABC1234',
          status: 'active',
          startsAt: new Date(`${startsAt}:00+08:00`),
        },
      ]);
    });

    it('reads the times on a clock where the HOA is', async () => {
      await testDatabase.across((tx) =>
        tx.insert(duesSettings).values({ hoaId: greenfield.hoaId, timeZone: 'Asia/Tokyo' }),
      );
      await create(guest({ startsAt: '2090-05-01T14:00', endsAt: '2090-05-01T20:00' }));

      expect(await stored()).toMatchObject([
        {
          startsAt: new Date('2090-05-01T14:00:00+09:00'),
          endsAt: new Date('2090-05-01T20:00:00+09:00'),
        },
      ]);
    });

    it.each(['delivery', 'service'])('makes a %s pass that is valid at once', async (type) => {
      await create(guest({ type }));

      expect(await stored()).toMatchObject([{ type, status: 'active' }]);
    });

    it('lets a construction pass wait for approval', async () => {
      await create(guest({ type: 'construction' }));

      expect(await stored()).toMatchObject([{ status: 'waiting_approval' }]);
      expect(listOf(await get('passes', juan)).items).toMatchObject([
        { status: 'waiting_approval' },
      ]);
    });

    it('lets an HOA Admin make one for any lot of their HOA', async () => {
      expect((await create(guest(), maria, lot15)).status).toBe(201);
      expect(await stored()).toMatchObject([{ lotId: lot15, createdByAccountId: maria.accountId }]);
    });

    it.each([
      ['no name', { visitorName: '  ' }, 'visitorName', 'Enter the name of your visitor.'],
      ['nobody', { people: 0 }, 'people', 'The number of people must be 1 to 20.'],
      ['21 people', { people: 21 }, 'people', 'The number of people must be 1 to 20.'],
      ['a long note', { note: 'a'.repeat(201) }, 'note', 'Use at most 200 characters.'],
      [
        'a long plate number',
        { plateNumber: 'ABCDE123456' },
        'plateNumber',
        'Use at most 10 letters and numbers.',
      ],
      [
        'a plate number with other signs',
        { plateNumber: 'ABC*1' },
        'plateNumber',
        'Use at most 10 letters and numbers.',
      ],
      ['another type', { type: 'party' }, 'type', 'Pick what the visit is for.'],
      ['no start', { startsAt: '' }, 'startsAt', 'Pick when the visit starts.'],
      ['no such day', { endsAt: '2090-02-30T10:00' }, 'endsAt', 'Pick when the visit ends.'],
    ])('refuses %s', async (_what, changes, field, message) => {
      expect(await create(guest(changes))).toMatchObject(problem(field, message));
      expect(await stored()).toEqual([]);
    });

    it('refuses a name of more than 100 characters', async () => {
      expect((await create(guest({ visitorName: 'a'.repeat(101) }))).status).toBe(400);
      expect((await create(guest({ visitorName: 'a'.repeat(100) }))).status).toBe(201);
    });

    it.each([
      [
        'an end before the start',
        { startsAt: inManila(3 * HOUR), endsAt: inManila(2 * HOUR) },
        'endsAt',
        'Pick an end after the start.',
      ],
      [
        'a start in the past',
        { startsAt: inManila(-HOUR) },
        'startsAt',
        'Pick a start that has not passed yet.',
      ],
      [
        'one visit of more than 24 hours',
        { startsAt: '2090-05-01T14:00', endsAt: '2090-05-02T14:01' },
        'endsAt',
        'A pass for one visit lasts at most 24 hours. Pick an earlier end, or a multi-day pass.',
      ],
      [
        'more than 7 days',
        { multiDay: true, startsAt: '2090-05-01T14:00', endsAt: '2090-05-08T14:01' },
        'endsAt',
        'A multi-day pass lasts at most 7 days.',
      ],
    ])('refuses %s', async (_what, changes, field, message) => {
      expect(await create(guest(changes))).toMatchObject(problem(field, message));
      expect(await stored()).toEqual([]);
    });

    it('takes a visit of exactly 24 hours, and exactly 7 days on a multi-day pass', async () => {
      const startsAt = '2090-05-01T14:00';

      expect((await create(guest({ startsAt, endsAt: '2090-05-02T14:00' }))).status).toBe(201);
      expect(
        (await create(guest({ multiDay: true, startsAt, endsAt: '2090-05-08T14:00' }))).status,
      ).toBe(201);
    });

    it('takes the minute that runs now as a start, but not the one before', async () => {
      // Not in the last seconds of a minute, which could end before the request arrives.
      const left = MINUTE - (Date.now() % MINUTE);
      if (left < 5000) {
        await new Promise((resolve) => {
          setTimeout(resolve, left);
        });
      }
      expect((await create(guest({ startsAt: inManila(0) }))).status).toBe(201);
      expect(await create(guest({ startsAt: inManila(-MINUTE) }))).toMatchObject(
        problem('startsAt', 'Pick a start that has not passed yet.'),
      );
      expect(await create(guest({ type: 'construction', startsAt: inManila(0) }))).toMatchObject(
        problem('startsAt', 'Pick a later start, so your admin can approve the pass first.'),
      );
    });

    it('refuses a pass for another lot, or a lot of another HOA', async () => {
      const riverside = await createHoa(testDatabase, 'Riverside Homes', ['Lot 1']);
      const [elsewhere = 0] = riverside.lotIds;

      expect((await create(guest(), juan, lot15)).status).toBe(404);
      expect((await create(guest(), juan, elsewhere)).status).toBe(404);
      expect((await create(guest(), maria, elsewhere)).status).toBe(404);
      expect(await stored()).toEqual([]);
    });

    it('refuses a guard, someone waiting, someone removed and someone signed out', async () => {
      const { hoaId } = greenfield;
      const waiting = await requestedBy(testDatabase, testApp.auth, {
        name: 'Ben Santos',
        hoaId,
        lotId: lot14,
      });
      const removed = await member('Carla Lim', lot14);
      await testDatabase.across((tx) =>
        tx
          .update(memberships)
          .set({ status: 'removed' })
          .where(eq(memberships.accountId, removed.accountId)),
      );

      expect((await create(guest(), guard)).status).toBe(403);
      expect((await create(guest(), removed)).status).toBeGreaterThanOrEqual(401);
      const cookie = await signInCookie(testApp.auth, waiting.email);
      expect((await create(guest(), { cookie })).status).toBeGreaterThanOrEqual(401);
      const signedOut = await testApp.send('POST', `lots/${String(lot14)}/passes`, {
        body: guest(),
      });
      expect(signedOut.status).toBe(401);
      expect(await stored()).toEqual([]);
    });

    it('refuses a locked account, whose correct password opens nothing', async () => {
      const { email } = juan;
      for (let tries = 0; tries < 5; tries += 1) {
        await testApp.send('POST', 'auth/sign-in', {
          body: { email, password: 'not-the-password' },
        });
      }
      const { status, cookie } = await testApp.send('POST', 'auth/sign-in', {
        body: { email, password: TEST_PASSWORD },
      });

      expect(status).toBeGreaterThanOrEqual(400);
      expect((await create(guest(), { cookie })).status).toBe(401);
      expect(await stored()).toEqual([]);
    });
  });

  describe('the codes', () => {
    it('shows the backup code to the person who made the pass, and to nobody else', async () => {
      const anna = await member('Anna Cruz', lot14);
      const passId = idOf(await create(guest()));

      const mine = await get(`passes/${String(passId)}`, juan);
      expect(mine.body).toMatchObject({
        visitorName: 'Ana Cruz',
        hoaName: 'Greenfield Village',
        lotName: 'Lot 14',
        timeZone: 'Asia/Manila',
        status: 'active',
        backupCode: expect.stringMatching(/^[2-9A-HJ-NP-Z]{8}$/),
      });
      // The same code each time, so what was shared keeps working.
      expect((await get(`passes/${String(passId)}`, juan)).body).toEqual(mine.body);
      expect((await get(`passes/${String(passId)}`, anna)).body).toMatchObject({
        visitorName: 'Ana Cruz',
        backupCode: null,
      });
    });

    it('is gone once the pass has ended', async () => {
      const passId = idOf(await create(guest()));
      await shift(passId, -8 * HOUR);

      expect((await get(`passes/${String(passId)}`, juan)).body).toMatchObject({
        status: 'ended',
        backupCode: null,
      });
    });

    it('stays out of the database, the answers and the logs, as do the visitor’s details in logs', async () => {
      const passId = idOf(await create(guest({ note: 'Birthday visit', plateNumber: 'NAB 5521' })));
      const { backupCode } = z
        .object({ backupCode: z.string() })
        .parse((await get(`passes/${String(passId)}`, juan)).body);

      expect(JSON.stringify(await stored())).not.toContain(backupCode);
      const list = JSON.stringify((await get('passes', juan)).body);
      expect(list).not.toContain(backupCode);
      expect(list).not.toMatch(/seed|hash|token/i);

      await create(guest({ visitorName: '', note: 'Birthday visit' }));
      const logs = testApp.logged.join('\n');
      expect(logs).toContain('pass_created');
      expect(logs).not.toMatch(/Ana Cruz|Birthday|NAB|5521/);
      expect(logs).not.toContain(backupCode);
    });
  });

  it('stays out of the logs when saving it goes wrong', async () => {
    const { db } = testDatabase;
    await db.execute(
      sql`ALTER TABLE passes ADD CONSTRAINT made_up_failure CHECK (visitor_name <> 'Ana Cruz')`,
    );
    try {
      expect(
        (await create(guest({ note: 'Birthday visit', plateNumber: 'NAB 5521' }))).status,
      ).toBe(500);
    } finally {
      await db.execute(sql`ALTER TABLE passes DROP CONSTRAINT made_up_failure`);
    }
    const logs = testApp.logged.join('\n');
    expect(logs).toContain('made_up_failure');
    expect(logs).not.toMatch(/Ana Cruz|Birthday|5521/);
  });

  describe('the lists', () => {
    it('splits the passes of the lot by whether they can still be used', async () => {
      const later = guest({ visitorName: 'Later', startsAt: inManila(3 * HOUR) });
      await create(later);
      await create(guest({ visitorName: 'Sooner' }));
      const ended = idOf(await create(guest({ visitorName: 'Ended' })));
      await shift(ended, -8 * HOUR);
      const late = idOf(await create(guest({ visitorName: 'Too late', type: 'construction' })));
      await shift(late, -2 * HOUR);
      const cancelled = idOf(await create(guest({ visitorName: 'Cancelled' })));
      await testDatabase.across((tx) =>
        tx.update(passes).set({ status: 'cancelled' }).where(eq(passes.id, cancelled)),
      );

      const active = await get('passes', juan);
      expect(namesOf(active)).toEqual(['Sooner', 'Later']);
      expect(active.body).toMatchObject({
        total: 2,
        lot: { id: lot14, name: 'Lot 14' },
        timeZone: 'Asia/Manila',
      });
      expect(listOf(await get('passes?group=history', juan))).toMatchObject({
        total: 3,
        items: [
          { visitorName: 'Cancelled', status: 'cancelled' },
          { visitorName: 'Too late', status: 'not_approved' },
          { visitorName: 'Ended', status: 'ended' },
        ],
      });
      expect(namesOf(await get('passes?page=2&pageSize=1', juan))).toEqual(['Later']);
    });

    it('shows a member the passes of the others in their lot, and of no other lot', async () => {
      const passId = idOf(await create(guest()));
      const anna = await member('Anna Cruz', lot14);
      const pedro = await member('Pedro Reyes', lot15);
      await testDatabase.across((tx) =>
        tx
          .update(memberships)
          .set({ joinedAt: new Date(Date.now() - HOUR) })
          .where(eq(memberships.accountId, anna.accountId)),
      );

      expect(namesOf(await get('passes', anna))).toEqual(['Ana Cruz']);
      expect(namesOf(await get('passes', pedro))).toEqual([]);
      expect((await get(`passes/${String(passId)}`, pedro)).status).toBe(404);
      expect((await get(`passes/${String(passId)}`, guard)).status).toBe(403);
    });

    it('keeps the visitors of the people before them from a new member', async () => {
      const passId = idOf(await create(guest()));
      const anna = await member('Anna Cruz', lot14);
      await testDatabase.across((tx) =>
        tx
          .update(memberships)
          .set({ joinedAt: new Date(Date.now() + HOUR) })
          .where(eq(memberships.accountId, anna.accountId)),
      );

      expect(namesOf(await get('passes', anna))).toEqual([]);
      expect((await get(`passes/${String(passId)}`, anna)).status).toBe(404);
    });

    it('tells the form which lot it is for', async () => {
      expect((await get('pass-form', juan)).body).toEqual({
        lot: { id: lot14, name: 'Lot 14' },
        timeZone: 'Asia/Manila',
        needsApproval: ['construction', 'staff'],
      });
    });
  });
});

describe('what a pass is at a moment', () => {
  const now = new Date('2026-12-29T14:00:00Z');
  const type = 'guest';
  const startsAt = now;
  const endsAt = now;
  const later = new Date(now.getTime() + 1);

  it('ends exactly at its end, and is not approved exactly at its start', () => {
    expect(statusAt({ type, status: 'active', startsAt, endsAt }, now)).toBe('ended');
    expect(statusAt({ type, status: 'active', startsAt, endsAt: later }, now)).toBe('active');
    expect(statusAt({ type, status: 'waiting_approval', startsAt, endsAt: later }, now)).toBe(
      'not_approved',
    );
    expect(
      statusAt({ type, status: 'waiting_approval', startsAt: later, endsAt: later }, now),
    ).toBe('waiting_approval');
    // One for household staff goes on for months, so it can still be approved.
    expect(
      statusAt({ type: 'staff', status: 'waiting_approval', startsAt, endsAt: later }, now),
    ).toBe('waiting_approval');
    expect(statusAt({ type: 'staff', status: 'waiting_approval', startsAt, endsAt }, now)).toBe(
      'not_approved',
    );
    expect(statusAt({ type, status: 'cancelled', startsAt, endsAt }, now)).toBe('cancelled');
  });
});
