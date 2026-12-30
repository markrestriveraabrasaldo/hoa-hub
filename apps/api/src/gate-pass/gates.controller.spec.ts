import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createHoa, signedInAs, type TestHoa } from '../../test/hoas.js';
import { type Answer, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { signInCookie } from '../../test/accounts.js';
import { areas, hoaAreas, type MembershipRole, sessions } from '../auth/auth.schema.js';
import { gateDuties, gates } from './gate-pass.schema.js';

const testDatabase = openTestDatabase();

interface Person {
  readonly cookie: string;
  readonly email: string;
  readonly accountId: number;
}

async function area(name: string, parentId?: number): Promise<number> {
  const [row] = await testDatabase.db
    .insert(areas)
    .values({ kind: parentId === undefined ? 'village' : 'phase', name, parentId })
    .returning({ id: areas.id });
  return row?.id ?? 0;
}

function idAt({ body }: Answer, name?: string): number {
  const found =
    typeof body === 'object' && body !== null && 'items' in body && Array.isArray(body.items)
      ? (body.items.find((item: { name: unknown }) => item.name === name) as unknown)
      : body;
  if (
    typeof found === 'object' &&
    found !== null &&
    'id' in found &&
    typeof found.id === 'number'
  ) {
    return found.id;
  }
  throw new Error('The answer holds no id.');
}

describe('gates of an HOA', () => {
  let testApp: TestApp;
  let maple: TestHoa;
  let hoa3b: TestHoa;
  let maria: Person;
  let rico: Person;
  /** Maple Grove and its phases 4 to 7, and phase 3B of another HOA. */
  let village: number;
  let phases: readonly number[];
  let phase3b: number;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    maple = await createHoa(testDatabase, 'Maple HOA');
    hoa3b = await createHoa(testDatabase, 'WC-3B');
    village = await area('Maple Grove');
    phases = [
      await area('Phase 4', village),
      await area('Phase 5', village),
      await area('Phase 6', village),
      await area('Phase 7', village),
    ];
    phase3b = await area('Phase 3B', await area('WC Village 3'));
    await testDatabase.across((tx) =>
      tx.insert(hoaAreas).values([
        { hoaId: maple.hoaId, areaId: village },
        { hoaId: hoa3b.hoaId, areaId: phase3b },
      ]),
    );
    maria = await person('Maria Lim', 'hoa_admin');
    rico = await person('Rico Santos', 'security');
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  function person(name: string, role: MembershipRole, hoa = maple): Promise<Person> {
    return signedInAs(testDatabase, testApp.auth, { name, role, hoaId: hoa.hoaId });
  }

  function send(method: 'GET' | 'POST' | 'PUT', path: string, by: Person, body?: object) {
    return testApp.send(method, path, {
      cookie: by.cookie,
      ...(body === undefined ? {} : { body }),
    });
  }

  async function guardId(name: string, by = maria): Promise<number> {
    return idAt(await send('GET', 'gates/guards', by), name);
  }

  const goTo = (gateId: number, by = rico) => send('PUT', 'gate-duty', by, { gateId });
  const dutyOf = async (by = rico): Promise<unknown> => (await send('GET', 'gate-duty', by)).body;

  /** Who an admin sees at a gate. */
  const onDutyAt = async (name: string) => {
    const { items } = z
      .object({ items: z.array(z.object({ name: z.string(), onDuty: z.array(z.unknown()) })) })
      .parse((await send('GET', 'gates', maria)).body);
    return items.find((one) => one.name === name)?.onDuty;
  };

  /** Makes a gate with these phases of Maple Grove, by position. */
  async function gate(name: string, covers: readonly number[], guardIds: readonly number[] = []) {
    const answer = await send('POST', 'gates', maria, {
      name,
      areaIds: covers.map((index) => phases[index]),
      guardIds,
    });
    return idAt(answer);
  }

  describe('for an HOA Admin', () => {
    it('makes a gate for some phases, and one for the whole village', async () => {
      const ricoId = await guardId('Rico Santos');
      await gate('North Gate', [0, 1], [ricoId]);
      const whole = { name: 'Main Gate', areaIds: [village], guardIds: [] };

      expect((await send('POST', 'gates', maria, whole)).status).toBe(201);

      expect((await send('GET', 'gates', maria)).body).toMatchObject({
        total: 2,
        items: [
          { name: 'Main Gate', areas: [{ id: village, name: 'Maple Grove' }], guards: [] },
          {
            name: 'North Gate',
            areas: [{ name: 'Maple Grove, Phase 4' }, { name: 'Maple Grove, Phase 5' }],
            guards: [{ id: ricoId, name: 'Rico Santos' }],
          },
        ],
      });
      expect((await send('GET', 'gates/areas', maria)).body).toMatchObject({
        total: 5,
        items: [{ name: 'Maple Grove' }, {}, {}, {}, { name: 'Maple Grove, Phase 7' }],
      });
    });

    it("refuses another HOA's area, and leaves the gate as it was", async () => {
      const id = await gate('North Gate', [0]);
      const refused = await send('PUT', `gates/${String(id)}`, maria, {
        name: 'North Gate 2',
        areaIds: [phases[0], phase3b],
        guardIds: [],
      });

      expect(refused).toMatchObject({
        status: 400,
        body: {
          fields: [{ field: 'areaIds', message: 'A gate can only cover areas your HOA owns.' }],
        },
      });
      expect((await send('GET', 'gates', maria)).body).toMatchObject({
        items: [{ name: 'North Gate', areas: [{ id: phases[0] }] }],
      });
    });

    it('refuses a name that is taken, no name and no area', async () => {
      await gate('North Gate', [0]);
      const input = { name: 'North Gate', areaIds: phases, guardIds: [] };

      expect(await send('POST', 'gates', maria, input)).toMatchObject({
        status: 400,
        body: {
          fields: [{ field: 'name', message: 'There is already a gate with this name.' }],
        },
      });
      expect(
        await send('POST', 'gates', maria, { ...input, name: ' ', areaIds: [] }),
      ).toMatchObject({ status: 400, body: { fields: [{ field: 'name' }, { field: 'areaIds' }] } });
      await expect(testDatabase.across((tx) => tx.$count(gates))).resolves.toBe(1);
    });

    it('refuses anyone who is not a guard of this HOA', async () => {
      await person('Ben Aquino', 'security', hoa3b);
      const liza = await person('Liza Tan', 'hoa_admin', hoa3b);
      const input = { name: 'North Gate', areaIds: phases };

      const answers = [
        await send('POST', 'gates', maria, {
          ...input,
          guardIds: [await guardId('Ben Aquino', liza)],
        }),
        await send('POST', 'gates', maria, { ...input, guardIds: [999] }),
      ];

      expect(answers.map(({ status }) => status)).toEqual([400, 400]);
      expect(answers[0]?.body).toMatchObject({ fields: [{ field: 'guardIds' }] });
      expect((await send('GET', 'gates/guards', maria)).body).toMatchObject({
        total: 1,
        items: [{ name: 'Rico Santos' }],
      });
    });

    it('stops covering an area the HOA no longer owns', async () => {
      await gate('North Gate', [0]);
      await testDatabase.across((tx) => tx.delete(hoaAreas));

      expect((await send('GET', 'gates', maria)).body).toMatchObject({ items: [{ areas: [] }] });
    });

    it('records the gate, its coverage and its guards in the audit trail', async () => {
      const ricoId = await guardId('Rico Santos');
      const id = await gate('North Gate', [0, 1], [ricoId]);
      const change = { name: 'Old Gate', areaIds: [phases[1], phases[2]], guardIds: [] };
      expect((await send('PUT', `gates/${String(id)}`, maria, change)).status).toBe(204);
      // The same again changes nothing.
      await send('PUT', `gates/${String(id)}`, maria, change);

      const trail = (await send('GET', 'audit-trail', maria)).body;
      const inTrail = { actorName: 'Maria Lim' };
      expect(trail).toMatchObject({
        total: 6,
        items: [
          {
            ...inTrail,
            action: 'guard_unassigned',
            personName: 'Rico Santos',
            details: { gate: 'Old Gate' },
          },
          {
            ...inTrail,
            action: 'gate_coverage_changed',
            details: {
              gate: 'Old Gate',
              added: ['Maple Grove, Phase 6'],
              removed: ['Maple Grove, Phase 4'],
            },
          },
          { action: 'gate_renamed', details: { gate: 'Old Gate', from: 'North Gate' } },
          { action: 'guard_assigned', personName: 'Rico Santos', details: { gate: 'North Gate' } },
          { action: 'gate_coverage_changed', details: { gate: 'North Gate', removed: [] } },
          { action: 'gate_created', details: { gate: 'North Gate' } },
        ],
      });
    });

    it("does not reach another HOA's gates", async () => {
      const id = await gate('North Gate', [0]);
      const liza = await person('Liza Tan', 'hoa_admin', hoa3b);
      const body = { name: 'Mine', areaIds: [phase3b], guardIds: [] };

      expect((await send('PUT', `gates/${String(id)}`, liza, body)).status).toBe(404);
      expect((await send('GET', 'gates', liza)).body).toMatchObject({ items: [], total: 0 });
    });

    it('is not for a guard', async () => {
      const id = await gate('North Gate', [0]);
      const body = { name: 'Mine', areaIds: [phases[0]], guardIds: [] };

      const answers = [
        await send('GET', 'gates', rico),
        await send('GET', 'gates/areas', rico),
        await send('GET', 'gates/guards', rico),
        await send('POST', 'gates', rico, body),
        await send('PUT', `gates/${String(id)}`, rico, body),
      ];

      expect(answers.map(({ status }) => status)).toEqual([403, 403, 403, 403, 403]);
    });
  });

  describe('the gate a guard is on duty at', () => {
    let north: number;
    let south: number;
    let west: number;

    beforeEach(async () => {
      const ricoId = await guardId('Rico Santos');
      north = await gate('North Gate', [0, 1], [ricoId]);
      south = await gate('South Gate', [2, 3], [ricoId]);
      west = await gate('West Gate', [0]);
    });

    it('is one of the gates they are assigned to, and they can change it', async () => {
      expect(await dutyOf()).toMatchObject({
        gateId: null,
        gates: [{ id: north, name: 'North Gate', areas: [{}, {}] }, { id: south }],
      });

      expect((await goTo(north)).status).toBe(204);
      expect(await dutyOf()).toMatchObject({ gateId: north });
      expect((await goTo(south)).status).toBe(204);
      expect(await dutyOf()).toMatchObject({ gateId: south });
    });

    it("cannot be a gate they are not assigned to, or another HOA's", async () => {
      const ben = await person('Ben Aquino', 'security', hoa3b);

      expect(await goTo(west)).toMatchObject({
        status: 403,
        body: { code: 'not_assigned_to_gate' },
      });
      expect((await goTo(north, ben)).status).toBe(404);
      expect((await goTo(north, maria)).status).toBe(403);
      expect(await dutyOf()).toMatchObject({ gateId: null });
    });

    it('ends at once when an admin takes them off the gate, and only there', async () => {
      await goTo(north);
      const change = { name: 'North Gate', areaIds: [phases[0]], guardIds: [] };

      await send('PUT', `gates/${String(north)}`, maria, change);

      expect(await dutyOf()).toMatchObject({ gateId: null, gates: [{ id: south }] });
      expect((await goTo(north)).status).toBe(403);
    });

    it('stays when an admin changes something else about the gate', async () => {
      await goTo(north);

      await send('PUT', `gates/${String(north)}`, maria, {
        name: 'Front Gate',
        areaIds: phases,
        guardIds: [await guardId('Rico Santos')],
      });

      expect(await dutyOf()).toMatchObject({ gateId: north });
    });

    it('belongs to one phone, and ends when they sign out there', async () => {
      const otherPhone = { ...rico, cookie: await signInCookie(testApp.auth, rico.email) };
      await goTo(north);
      await goTo(south, otherPhone);
      expect(await dutyOf()).toMatchObject({ gateId: north });
      expect(await dutyOf(otherPhone)).toMatchObject({ gateId: south });

      await send('POST', 'auth/sign-out', rico);

      await expect(testDatabase.across((tx) => tx.$count(gateDuties))).resolves.toBe(1);
      expect(await dutyOf(otherPhone)).toMatchObject({ gateId: south });
    });

    describe('as the admins see it', () => {
      it('says who is there and since when, and nobody at the others', async () => {
        const before = Date.now();
        await goTo(north);

        const [duty] = z
          .array(z.object({ name: z.string(), since: z.string(), lastUsedAt: z.string() }))
          .parse(await onDutyAt('North Gate'));
        expect(duty?.name).toBe('Rico Santos');
        for (const at of [duty?.since, duty?.lastUsedAt]) {
          expect(Math.abs(Date.parse(at ?? '') - before)).toBeLessThan(60_000);
        }
        expect(await onDutyAt('South Gate')).toEqual([]);
        expect((await send('GET', 'gates', maria)).body).toMatchObject({ timeZone: 'Asia/Manila' });
      });

      it('follows the guard to another gate', async () => {
        await goTo(north);
        await goTo(south);

        expect(await onDutyAt('North Gate')).toEqual([]);
        expect(await onDutyAt('South Gate')).toMatchObject([{ name: 'Rico Santos' }]);
      });

      it('ends when the sign-in on that phone runs out', async () => {
        await goTo(north);
        await testDatabase.db
          .update(sessions)
          .set({ expiresAt: new Date(Date.now() - 1000) })
          .where(eq(sessions.accountId, rico.accountId));

        expect(await onDutyAt('North Gate')).toEqual([]);
      });

      it('has a guard with two phones at the gate they picked last, and only there', async () => {
        const otherPhone = { ...rico, cookie: await signInCookie(testApp.auth, rico.email) };
        await goTo(north);
        await goTo(south, otherPhone);

        expect(await onDutyAt('North Gate')).toEqual([]);
        expect(await onDutyAt('South Gate')).toMatchObject([{ name: 'Rico Santos' }]);

        await goTo(north);
        await goTo(north, otherPhone);
        expect(await onDutyAt('North Gate')).toMatchObject([{ name: 'Rico Santos' }]);
        expect(await onDutyAt('South Gate')).toEqual([]);
      });
    });

    it('is gone with a guard the HOA removes, who then is at no gate', async () => {
      await goTo(north);
      const id = await guardId('Rico Santos');

      await send('POST', `members/${String(id)}/remove`, maria);

      await expect(testDatabase.across((tx) => tx.$count(gateDuties))).resolves.toBe(0);
      expect((await send('GET', 'gates', maria)).body).toMatchObject({
        items: [{ guards: [] }, { guards: [] }, { guards: [] }],
      });
    });
  });
});
