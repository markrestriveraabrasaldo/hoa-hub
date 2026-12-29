import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createAccount, signInCookie } from '../../test/accounts.js';
import { createHoa, signedInAs } from '../../test/hoas.js';
import { startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import {
  accounts,
  areas,
  auditEntries,
  estates,
  hoaAreas,
  lots,
  memberships,
} from '../auth/auth.schema.js';
import {
  gateCoverages,
  gateEvents,
  type GateKind,
  gates,
  guardAssignments,
  logbookEntries,
  passes,
  visits,
  type VisitStatus,
} from './gate-pass.schema.js';

type Person = Awaited<ReturnType<typeof signedInAs>>;
type Owner = { readonly hoaId: number } | { readonly estateId: number };
interface Home {
  readonly hoaId: number;
  readonly lotId: number;
}
interface Gate {
  readonly id: number;
  readonly name: string;
}

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const testDatabase = openTestDatabase();

const dayInManila = (ago = 0): string =>
  new Date(Date.now() - ago + 8 * HOUR).toISOString().slice(0, 10);
/** This time of a day in Manila, `days` before today. */
const at = (days: number, time: string): Date =>
  new Date(`${dayInManila(days * DAY)}T${time}:00+08:00`);
const refused = (status: number) => expect.objectContaining({ status }) as unknown;
const logSchema = z.object({
  total: z.number(),
  items: z.array(
    z.object({
      visitorName: z.string(),
      status: z.string().nullable(),
      events: z.array(z.object({ kind: z.string(), gate: z.string() })),
    }),
  ),
});
const namesIn = (body: unknown) =>
  logSchema.parse(body).items.map(({ visitorName }) => visitorName);

function idOf(rows: readonly { readonly id: number }[]): number {
  const [row] = rows;
  if (row === undefined) {
    throw new Error('The database did not return the new row.');
  }
  return row.id;
}

/**
 * The gate-check spec, "Gate log visibility". Maple Grove and Aspen Court are
 * both in Greenwoods Estate. They share the Shared Gate, and Maple Grove also
 * has a South Gate of its own behind the East Outer Gate.
 */
describe('the gate log', () => {
  let testApp: TestApp;
  let estateId: number;
  let maple: Home;
  let aspen: Home;
  let maria: Person;
  let liza: Person;
  let rosa: Person;
  let rico: Person;
  let nilo: Person;
  let south: Gate;
  let north: Gate;
  let outer: Gate;
  let shared: Gate;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    estateId = idOf(
      await testDatabase.db.insert(estates).values({ name: 'Greenwoods Estate' }).returning(),
    );
    const mapleArea = await home('Maple Grove', 'Phase 6, Lot 14');
    const aspenArea = await home('Aspen Court', 'Lot 3');
    maple = mapleArea;
    aspen = aspenArea;
    const as = (name: string, role: 'hoa_admin' | 'security' | 'estate_admin', owner: Owner) =>
      signedInAs(testDatabase, testApp.auth, { name, role, ...owner });
    maria = await as('Maria Lim', 'hoa_admin', { hoaId: maple.hoaId });
    liza = await as('Liza Tan', 'hoa_admin', { hoaId: aspen.hoaId });
    rosa = await as('Rosa Garcia', 'estate_admin', { estateId });
    rico = await as('Rico Santos', 'security', { hoaId: maple.hoaId });
    nilo = await as('Nilo Garcia', 'security', { estateId });
    south = await gate('South Gate', 'village', { hoaId: maple.hoaId }, [mapleArea.areaId], rico);
    north = await gate('North Gate', 'village', { hoaId: maple.hoaId }, [mapleArea.areaId], rico);
    const both = [mapleArea.areaId, aspenArea.areaId];
    outer = await gate('East Outer Gate', 'outer', { estateId }, both, nilo);
    shared = await gate('Shared Gate', 'village', { estateId }, both, nilo);
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  /** An HOA with one lot, and the village that it is in. */
  const home = async (name: string, lotName: string) => {
    const { hoaId, lotIds } = await createHoa(testDatabase, name, [lotName]);
    const areaId = await testDatabase.across(async (tx) => {
      const id = idOf(
        await tx.insert(areas).values({ kind: 'village', name, estateId }).returning(),
      );
      await tx.insert(hoaAreas).values({ hoaId, areaId: id });
      await tx.update(lots).set({ areaId: id }).where(eq(lots.hoaId, hoaId));
      return id;
    });
    return { hoaId, lotId: lotIds[0] ?? 0, areaId };
  };

  const gate = (
    name: string,
    kind: GateKind,
    owner: Owner,
    areaIds: readonly number[],
    guard: Person,
  ): Promise<Gate> =>
    testDatabase.across(async (tx) => {
      const id = idOf(
        await tx
          .insert(gates)
          .values({ ...owner, kind, name })
          .returning(),
      );
      await tx
        .insert(gateCoverages)
        .values(areaIds.map((areaId) => ({ ...owner, gateId: id, areaId })));
      const place = idOf(
        await tx.select().from(memberships).where(eq(memberships.accountId, guard.accountId)),
      );
      await tx.insert(guardAssignments).values({ ...owner, gateId: id, membershipId: place });
      return { id, name };
    });

  const pass = ({ hoaId, lotId }: Home, visitorName: string, endsAt: Date) =>
    testDatabase.across(async (tx) =>
      idOf(
        await tx
          .insert(passes)
          .values({
            hoaId,
            lotId,
            createdByAccountId: maria.accountId,
            type: 'guest',
            visitorName,
            people: 2,
            plateNumber: 'NAB1234',
            startsAt: at(3, '08:00'),
            endsAt,
            multiDay: true,
            status: 'active',
            codeSeed: randomUUID(),
            linkTokenHash: randomUUID(),
            backupCodeHash: randomUUID(),
          })
          .returning({ id: passes.id }),
      ),
    );

  const event = (
    who: Home,
    passId: number,
    visitId: number | null,
    [kind, place, when]: Step,
    values: Partial<typeof gateEvents.$inferInsert> = {},
  ) =>
    testDatabase.across((tx) =>
      tx.insert(gateEvents).values({
        hoaId: who.hoaId,
        passId,
        visitId,
        gateId: place.id,
        gateName: place.name,
        guardAccountId: isOfEstate(place) ? nilo.accountId : rico.accountId,
        kind,
        createdAt: when,
        ...values,
      }),
    );
  const isOfEstate = ({ id }: Gate) => id === outer.id || id === shared.id;

  type Step = readonly ['check_in' | 'check_out' | 'refused', Gate, Date];
  /** A visit with what happened at each gate. */
  const visit = async (
    who: Home,
    visitorName: string,
    steps: readonly Step[],
    {
      status = 'in',
      endsAt = new Date(Date.now() + DAY),
    }: { status?: VisitStatus; endsAt?: Date } = {},
  ) => {
    const passId = await pass(who, visitorName, endsAt);
    const visitId = await testDatabase.across(async (tx) =>
      idOf(
        await tx
          .insert(visits)
          .values({ hoaId: who.hoaId, passId, day: dayInManila(), status })
          .returning({ id: visits.id }),
      ),
    );
    for (const step of steps) {
      await event(who, passId, visitId, step);
    }
    return passId;
  };
  const refuse = async (who: Home, visitorName: string, place: Gate, when: Date) =>
    event(
      who,
      await pass(who, visitorName, new Date(Date.now() + DAY)),
      null,
      ['refused', place, when],
      { reason: 'other', note: 'Smelled of drink' },
    );
  const onPaper = (who: Home, visitorName: string, place: Gate, cameInAt: Date) =>
    testDatabase.across((tx) =>
      tx.insert(logbookEntries).values({
        ...who,
        gateId: place.id,
        gateName: place.name,
        visitorName,
        cameInAt,
        leftAt: new Date(cameInAt.getTime() + HOUR),
        enteredByAccountId: maria.accountId,
        requestKey: randomUUID(),
      }),
    );

  const get = (path: string, { cookie }: { cookie: string }) =>
    testApp.send('GET', path, { cookie });
  const yesterdayFor = (who: Person, more = '') =>
    get(`gate-log?day=${dayInManila(DAY)}${more}`, who);
  const onDuty = (who: Person, { id }: Gate) =>
    testApp.send('PUT', 'gate-duty', { cookie: who.cookie, body: { gateId: id } });

  const statusesFor = async (who: Person) =>
    Object.fromEntries(
      logSchema
        .parse((await yesterdayFor(who)).body)
        .items.map(({ visitorName, status }) => [visitorName, status]),
    );

  /** Ana went to Maple Grove by both gates, and Ben to Aspen Court by the shared one. */
  const yesterday = async () => {
    await visit(
      maple,
      'Ana Cruz',
      [
        ['check_in', outer, at(1, '09:00')],
        ['check_in', south, at(1, '09:10')],
        ['check_out', south, at(1, '11:00')],
      ],
      { status: 'out' },
    );
    await visit(aspen, 'Ben Torres', [['check_in', shared, at(1, '10:00')]]);
    await visit(maple, 'Carla Lim', [['check_in', shared, at(1, '10:30')]]);
  };

  it('shows an HOA Admin the whole trip to their lots', async () => {
    await yesterday();
    expect(await yesterdayFor(maria)).toMatchObject({
      status: 200,
      body: {
        day: dayInManila(DAY),
        timeZone: 'Asia/Manila',
        total: 2,
        items: [
          { visitorName: 'Carla Lim', status: 'in' },
          {
            kind: 'visit',
            visitorName: 'Ana Cruz',
            type: 'guest',
            people: 2,
            plateNumber: 'NAB1234',
            hoaName: 'Maple Grove',
            lotName: 'Phase 6, Lot 14',
            status: 'out',
            events: [
              {
                kind: 'check_in',
                gate: 'East Outer Gate',
                at: at(1, '09:00').toISOString(),
                guard: 'Nilo Garcia',
              },
              { kind: 'check_in', gate: 'South Gate', guard: 'Rico Santos' },
              { kind: 'check_out', gate: 'South Gate' },
            ],
          },
        ],
      },
    });
  });

  it('shows an HOA Admin only their own lots at a shared gate', async () => {
    await yesterday();
    const atShared = `&gateId=${String(shared.id)}`;
    expect(namesIn((await yesterdayFor(maria, atShared)).body)).toEqual(['Carla Lim']);
    expect(namesIn((await yesterdayFor(liza, atShared)).body)).toEqual(['Ben Torres']);
    // Still the whole trip, when they look at one gate of it.
    const { body } = await yesterdayFor(maria, `&gateId=${String(outer.id)}`);
    expect(logSchema.parse(body)).toMatchObject({
      total: 1,
      items: [{ visitorName: 'Ana Cruz', events: [{}, { gate: 'South Gate' }, {}] }],
    });
    // A gate where nobody went to one of their lots is not there for them.
    expect((await yesterdayFor(liza, `&gateId=${String(south.id)}`)).status).toBe(404);
    expect((await yesterdayFor(liza, `&gateId=${String(outer.id)}`)).status).toBe(404);
    expect((await get('gate-log/gates', maria)).body).toEqual([outer, north, shared, south]);
    expect((await get('gate-log/gates', liza)).body).toEqual([shared]);
  });

  it('shows an Estate Admin only what happened at the estate’s gates', async () => {
    await yesterday();
    const { status, body } = await yesterdayFor(rosa);
    expect(status).toBe(200);
    expect(logSchema.parse(body)).toEqual({
      total: 3,
      items: [
        {
          visitorName: 'Carla Lim',
          status: 'in',
          events: [{ kind: 'check_in', gate: 'Shared Gate' }],
        },
        {
          visitorName: 'Ben Torres',
          status: 'in',
          events: [{ kind: 'check_in', gate: 'Shared Gate' }],
        },
        // They left the village, and not yet the estate.
        {
          visitorName: 'Ana Cruz',
          status: 'in',
          events: [{ kind: 'check_in', gate: 'East Outer Gate' }],
        },
      ],
    });
    expect(JSON.stringify(body)).not.toContain('South Gate');
    expect((await get('gate-log/gates', rosa)).body).toEqual([outer, shared]);
  });

  it('refuses an Estate Admin the log of a village’s gate as not found', async () => {
    await yesterday();
    expect((await yesterdayFor(rosa, `&gateId=${String(south.id)}`)).status).toBe(404);
    expect((await yesterdayFor(rosa, `&gateId=${String(outer.id)}`)).status).toBe(200);
  });

  it('knows who left the estate by its outer gate', async () => {
    const steps: Step[] = [
      ['check_in', outer, at(1, '09:00')],
      ['check_in', south, at(1, '09:10')],
      ['check_out', south, at(1, '11:00')],
      ['check_out', outer, at(1, '11:10')],
    ];
    await visit(maple, 'Ana Cruz', steps, { status: 'out' });
    await visit(maple, 'Dan Reyes', steps.slice(0, 3), {
      status: 'out',
      endsAt: new Date(Date.now() - HOUR),
    });
    await visit(maple, 'Eva Tan', steps.slice(0, 2), { status: 'closed_no_checkout' });
    expect(await statusesFor(rosa)).toEqual({
      'Ana Cruz': 'out',
      'Dan Reyes': 'no_check_out',
      'Eva Tan': 'no_check_out',
    });
    expect(await statusesFor(maria)).toEqual({
      'Ana Cruz': 'out',
      'Dan Reyes': 'out',
      'Eva Tan': 'no_check_out',
    });
  });

  it('shows a guard today at the gate where they are, and nothing else', async () => {
    const now = new Date();
    await yesterday();
    await visit(
      maple,
      'Fe Santos',
      [
        ['check_in', south, at(1, '23:00')],
        ['check_out', south, now],
      ],
      { status: 'out' },
    );
    await visit(maple, 'Gil Ramos', [
      ['check_in', outer, now],
      ['check_in', south, now],
    ]);
    await visit(maple, 'Hana Diaz', [['check_in', north, now]]);
    expect(await get('gate-log/today', rico)).toMatchObject({
      status: 403,
      body: { code: 'not_on_duty' },
    });
    await onDuty(rico, south);

    const { status, body } = await get('gate-log/today', rico);
    expect(status).toBe(200);
    expect(body).toMatchObject({
      gate: 'South Gate',
      day: dayInManila(),
      checkedIn: 1,
      checkedOut: 1,
      total: 2,
    });
    expect(new Set(logSchema.parse(body).items)).toEqual(
      new Set([
        {
          visitorName: 'Gil Ramos',
          status: 'in',
          events: [{ kind: 'check_in', gate: 'South Gate' }],
        },
        {
          visitorName: 'Fe Santos',
          status: 'out',
          events: [{ kind: 'check_out', gate: 'South Gate' }],
        },
      ]),
    );
  });

  it('refuses a guard yesterday or another gate', async () => {
    await yesterday();
    await onDuty(rico, south);
    expect(await yesterdayFor(rico)).toEqual(refused(403));
    expect(await get(`gate-log?gateId=${String(north.id)}`, rico)).toEqual(refused(403));
    expect(await get(`gate-log/today?day=${dayInManila(DAY)}`, rico)).toEqual(refused(400));
    expect(await get(`gate-log/today?gateId=${String(north.id)}`, rico)).toEqual(refused(400));
    expect(await get('gate-log/gates', rico)).toEqual(refused(403));
  });

  it('shows an estate’s guard visitors to every HOA at their gate', async () => {
    const now = new Date();
    await visit(maple, 'Ana Cruz', [['check_in', shared, now]]);
    await visit(aspen, 'Ben Torres', [['check_in', shared, now]]);
    await visit(maple, 'Carla Lim', [['check_in', outer, now]]);
    await onDuty(nilo, shared);
    const { body } = await get('gate-log/today', nilo);
    expect(new Set(namesIn(body))).toEqual(new Set(['Ana Cruz', 'Ben Torres']));
    expect(body).toMatchObject({ gate: 'Shared Gate', checkedIn: 2, checkedOut: 0 });
  });

  it('has who was sent away and the paper logbook in it', async () => {
    await refuse(maple, 'Ivan Cruz', south, at(1, '12:00'));
    await onPaper(maple, 'Lito Garcia', south, at(1, '13:00'));
    await onPaper(aspen, 'Mila Reyes', shared, at(1, '14:00'));
    expect((await yesterdayFor(maria)).body).toMatchObject({
      total: 2,
      items: [
        {
          kind: 'logbook',
          visitorName: 'Lito Garcia',
          type: null,
          status: null,
          lotName: 'Phase 6, Lot 14',
          events: [
            { kind: 'check_in', gate: 'South Gate', guard: null },
            { kind: 'check_out', at: at(1, '14:00').toISOString() },
          ],
        },
        {
          kind: 'refused',
          visitorName: 'Ivan Cruz',
          reason: 'other',
          note: 'Smelled of drink',
          events: [{ kind: 'refused', gate: 'South Gate', guard: 'Rico Santos' }],
        },
      ],
    });
    expect(namesIn((await yesterdayFor(rosa)).body)).toEqual(['Mila Reyes']);
  });

  it('goes by the day in Manila, and gives one page at a time', async () => {
    await visit(maple, 'Before', [['check_in', south, at(2, '23:59')]]);
    await visit(maple, 'First', [['check_in', south, at(1, '00:00')]]);
    await visit(maple, 'Last', [['check_in', south, at(1, '23:59')]]);
    await visit(maple, 'Today', [['check_in', south, new Date()]]);
    expect(namesIn((await yesterdayFor(maria)).body)).toEqual(['Last', 'First']);
    expect((await yesterdayFor(maria, '&page=2&pageSize=1')).body).toMatchObject({
      total: 2,
      items: [{ visitorName: 'First' }],
    });
    expect(namesIn((await get('gate-log', maria)).body)).toEqual(['Today']);
    expect((await get('gate-log?day=2026-02-30', maria)).status).toBe(400);
  });

  it('leaves out the name of a guard whose details were erased', async () => {
    await yesterday();
    await testDatabase.db
      .update(accounts)
      .set({ erasedAt: new Date() })
      .where(eq(accounts.id, rico.accountId));
    expect(JSON.stringify((await yesterdayFor(maria)).body)).not.toContain('Rico');
  });

  it('is not for a member, or for anyone who is not signed in', async () => {
    const juan = await signedInAs(testDatabase, testApp.auth, {
      name: 'Juan Cruz',
      role: 'hoa_member',
      ...maple,
    });
    for (const path of ['gate-log', 'gate-log/gates', 'gate-log/today']) {
      expect((await get(path, juan)).status).toBe(403);
      expect((await get(path, { cookie: '' })).status).toBe(401);
    }
  });

  it('opens for a Product Owner, who leaves a line in the HOA’s audit trail', async () => {
    await yesterday();
    const { accountId, email } = await createAccount(testApp.auth, testDatabase.db, 'Sam Navarro', {
      productOwner: true,
    });
    const sam = { cookie: await signInCookie(testApp.auth, email) };
    const path = `hoas/${String(maple.hoaId)}/gate-log`;
    const { body } = await get(`${path}?day=${dayInManila(DAY)}`, sam);
    expect(namesIn(body)).toEqual(['Carla Lim', 'Ana Cruz']);
    const trail = await testDatabase.across((tx) =>
      tx.select().from(auditEntries).where(eq(auditEntries.action, 'support_gate_log_viewed')),
    );
    expect(trail).toMatchObject([
      {
        hoaId: maple.hoaId,
        actorAccountId: accountId,
        details: { day: dayInManila(DAY), page: 1 },
      },
    ]);
    expect((await get('hoas/999999/gate-log', sam)).status).toBe(404);
    expect((await get(path, maria)).status).toBe(403);
    expect((await get('gate-log', sam)).status).toBe(403);
  });
});
