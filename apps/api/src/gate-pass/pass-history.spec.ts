import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createHoa, signedInAs, type TestHoa } from '../../test/hoas.js';
import { startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { estates } from '../auth/auth.schema.js';
import { charges } from '../payments/payments.schema.js';
import { gateEvents, type GateEventKind, gates, passes, visits } from './gate-pass.schema.js';

type Person = Awaited<ReturnType<typeof signedInAs>>;

const HOUR = 60 * 60 * 1000;
const NOON = '2026-12-11T04:00:00.000Z';
const FIVE = '2026-12-11T09:00:00.000Z';
const NEXT_DAY = '2026-12-12T04:00:00.000Z';

const testDatabase = openTestDatabase();
/** This long from now, as a clock in Manila shows it. */
const inManila = (fromNow: number): string =>
  new Date(Date.now() + fromNow + 8 * HOUR).toISOString().slice(0, 16);

describe('the visits on a pass', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let lot14: number;
  let lot15: number;
  let juan: Person;
  let maria: Person;
  let guard: Person;
  let outerGate: number;
  let northGate: number;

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
    [outerGate = 0, northGate = 0] = await testDatabase.across(async (tx) => {
      const [estate] = await tx
        .insert(estates)
        .values({ name: 'Greenwoods Estate' })
        .returning({ id: estates.id });
      const made = await tx
        .insert(gates)
        .values([
          { estateId: estate?.id ?? 0, kind: 'outer', name: 'East Outer Gate' },
          { hoaId, kind: 'village', name: 'North Gate' },
        ])
        .returning({ id: gates.id });
      return made.map(({ id }) => id);
    });
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  const member = (name: string, lotId: number) =>
    signedInAs(testDatabase, testApp.auth, {
      name,
      role: 'hoa_member',
      hoaId: greenfield.hoaId,
      lotId,
    });
  const get = (path: string, { cookie }: Person) => testApp.send('GET', path, { cookie });
  const newPass = async ({ cookie }: Person, lotId: number): Promise<number> => {
    const { status, body } = await testApp.send('POST', `lots/${String(lotId)}/passes`, {
      cookie,
      body: {
        visitorName: 'Ana Cruz',
        type: 'guest',
        people: 3,
        multiDay: false,
        startsAt: inManila(HOUR),
        endsAt: inManila(7 * HOUR),
      },
    });
    expect(status).toBe(201);
    return z.object({ id: z.number() }).parse(body).id;
  };
  /** What the gate will write. */
  const visit = (
    passId: number,
    status: 'in' | 'out' | 'closed_no_checkout',
    events: readonly (readonly [GateEventKind, 'outer' | 'north', string])[],
  ) =>
    testDatabase.across(async (tx) => {
      const { hoaId } = greenfield;
      const [made] = await tx
        .insert(visits)
        .values({ hoaId, passId, status, day: events[0]?.[2].slice(0, 10) ?? '' })
        .returning({ id: visits.id });
      await tx.insert(gateEvents).values(
        events.map(([kind, gate, at]) => ({
          hoaId,
          passId,
          visitId: made?.id ?? 0,
          gateId: gate === 'outer' ? outerGate : northGate,
          gateName: gate === 'outer' ? 'East Outer Gate' : 'North Gate',
          guardAccountId: guard.accountId,
          kind,
          createdAt: new Date(at),
        })),
      );
    });

  it('are on the pass and in the history, with each gate and its time', async () => {
    const passId = await newPass(juan, lot14);
    const path = `passes/${String(passId)}`;
    expect((await get(path, juan)).body).toMatchObject({ visits: [] });

    await visit(passId, 'closed_no_checkout', [['check_in', 'north', NEXT_DAY]]);
    await visit(passId, 'out', [
      ['check_out', 'north', FIVE],
      ['check_in', 'outer', NOON],
    ]);
    const expected = [
      {
        status: 'out',
        events: [
          { kind: 'check_in', gate: 'East Outer Gate', at: NOON },
          { kind: 'check_out', gate: 'North Gate', at: FIVE },
        ],
      },
      {
        status: 'closed_no_checkout',
        events: [{ kind: 'check_in', gate: 'North Gate', at: NEXT_DAY }],
      },
    ];

    const visitsIn = z.object({ visits: z.unknown() });
    expect(visitsIn.parse((await get(path, juan)).body).visits).toEqual(expected);
    // No guard is named, also not for an admin.
    expect(visitsIn.parse((await get(path, maria)).body).visits).toEqual(expected);

    await testDatabase.across((tx) =>
      tx.update(passes).set({ startsAt: new Date(NOON), endsAt: new Date(NEXT_DAY) }),
    );
    const lists = z.object({ items: z.array(visitsIn) });
    for (const [list, who] of [
      ['passes', juan],
      [`lots/${String(lot14)}/passes`, maria],
    ] as const) {
      const { body } = await get(`${list}?group=history`, who);
      expect(lists.parse(body).items).toEqual([{ visits: expected }]);
    }
  });

  it('stay with their own pass', async () => {
    const visited = await newPass(juan, lot14);
    const other = await newPass(juan, lot14);
    await visit(visited, 'in', [['check_in', 'north', NOON]]);

    expect((await get('passes', juan)).body).toMatchObject({
      items: [
        { id: visited, visits: [{ status: 'in' }] },
        { id: other, visits: [] },
      ],
    });
  });

  it('are not found by a member of another lot, who also can’t ask for the lot', async () => {
    const pedro = await member('Pedro Reyes', lot15);
    const passId = await newPass(juan, lot14);
    await visit(passId, 'in', [['check_in', 'north', NOON]]);

    expect((await get(`passes/${String(passId)}`, pedro)).status).toBe(404);
    expect((await get('passes?group=history', pedro)).body).toMatchObject({ total: 0, items: [] });
    // The passes of a lot by its id are for admins alone.
    expect((await get(`lots/${String(lot14)}/passes`, pedro)).status).toBe(403);
  });

  it('are the same for a lot with unpaid dues, and no answer says that they are unpaid', async () => {
    const paid = await newPass(await member('Pedro Reyes', lot15), lot15);
    await testDatabase.across((tx) =>
      tx.insert(charges).values({
        hoaId: greenfield.hoaId,
        lotId: lot14,
        kind: 'monthly_dues',
        month: '2026-01-01',
        amount: 150_000,
        dueOn: '2026-01-15',
      }),
    );

    // Making it checks that the server says yes.
    const passId = await newPass(juan, lot14);
    const { body } = await get(`passes/${String(passId)}`, juan);
    const { linkToken } = z.object({ linkToken: z.string() }).parse(body);
    const link = await testApp.send('POST', 'visitor-pass', { body: { token: linkToken } });
    expect(link).toMatchObject({ status: 200, body: { status: 'active' } });

    const other = await get(`passes/${String(paid)}`, maria);
    const own = await get(`passes/${String(passId)}`, maria);
    expect(fieldsOf(own.body)).toEqual(fieldsOf(other.body));
    const answers = [body, own.body, link.body, (await get('passes', juan)).body];
    expect(JSON.stringify(answers)).not.toMatch(/dues|overdue|unpaid|150000/i);
  });
});

function fieldsOf(body: unknown): string[] {
  return Object.keys(z.record(z.string(), z.unknown()).parse(body));
}
