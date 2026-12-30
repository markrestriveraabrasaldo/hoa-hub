import { readFile } from 'node:fs/promises';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAccount, signInCookie } from '../../test/accounts.js';
import { createHoa, signedInAs, type TestHoa } from '../../test/hoas.js';
import { type Answer, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { areas, auditEntries, hoaAreas, lots, type MembershipRole } from './auth.schema.js';

const testDatabase = openTestDatabase();

function idIn({ body }: Answer): number {
  if (typeof body === 'object' && body !== null && 'id' in body && typeof body.id === 'number') {
    return body.id;
  }
  throw new Error('The answer holds no id.');
}

function areaIdsOfLots({ hoaId }: TestHoa): Promise<(number | null)[]> {
  return testDatabase.across(async (tx) => {
    const rows = await tx
      .select({ areaId: lots.areaId })
      .from(lots)
      .where(eq(lots.hoaId, hoaId))
      .orderBy(asc(lots.id));
    return rows.map(({ areaId }) => areaId);
  });
}

describe('estates and areas', () => {
  let testApp: TestApp;
  let owner: string;
  let mapleHoa: TestHoa;
  let hoa3a: TestHoa;
  let maria: string;
  let liza: string;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    const { email } = await createAccount(testApp.auth, testDatabase.db, 'Sam Navarro', {
      productOwner: true,
    });
    owner = await signInCookie(testApp.auth, email);
    mapleHoa = await createHoa(testDatabase, 'Maple HOA', ['Lot 1', 'Lot 2']);
    hoa3a = await createHoa(testDatabase, 'WC-3A', ['Lot 1']);
    const admin = { role: 'hoa_admin' } as const;
    ({ cookie: maria } = await signedInAs(testDatabase, testApp.auth, {
      ...admin,
      name: 'Maria Lim',
      hoaId: mapleHoa.hoaId,
    }));
    ({ cookie: liza } = await signedInAs(testDatabase, testApp.auth, {
      ...admin,
      name: 'Liza Tan',
      hoaId: hoa3a.hoaId,
    }));
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  function post(path: string, body: object, cookie = owner): Promise<Answer> {
    return testApp.send('POST', path, { body, cookie });
  }

  function get(path: string, cookie = owner): Promise<Answer> {
    return testApp.send('GET', path, { cookie });
  }

  async function village(name: string, estateId: number | null = null): Promise<number> {
    return idIn(await post('villages', { name, estateId }));
  }

  async function phase(villageId: number, name: string): Promise<number> {
    return idIn(await post(`villages/${String(villageId)}/phases`, { name }));
  }

  function link(areaId: number, { hoaId }: TestHoa, cookie = owner): Promise<Answer> {
    return testApp.send('PUT', `areas/${String(areaId)}/hoa`, { body: { hoaId }, cookie });
  }

  function unlink(areaId: number, cookie = owner): Promise<Answer> {
    return testApp.send('DELETE', `areas/${String(areaId)}/hoa`, { cookie });
  }

  function remove(path: string, cookie = owner): Promise<Answer> {
    return testApp.send('DELETE', path, { cookie });
  }

  function saveLot(id: number | undefined, body: object, cookie = maria): Promise<Answer> {
    return testApp.send('PATCH', `lots/${String(id)}`, { body, cookie });
  }

  const free = async (search = ''): Promise<unknown> =>
    (await get(`areas/free?search=${encodeURIComponent(search)}`)).body;

  describe('the area tree', () => {
    it('shows two villages inside one estate, and one with no estate last', async () => {
      const estateId = idIn(await post('estates', { name: 'Greenwoods Estate' }));
      await village('Maple Grove');
      const wc = await village('WC Village 3', estateId);
      await village('Aspen', estateId);
      await phase(wc, 'Phase 10');
      await phase(wc, 'Phase 2');

      const estate = { id: estateId, name: 'Greenwoods Estate' };
      expect((await get('villages')).body).toMatchObject({
        total: 3,
        items: [
          { name: 'Aspen', estate, hoa: null, phases: [] },
          { name: 'WC Village 3', estate, phases: [{ name: 'Phase 2' }, { name: 'Phase 10' }] },
          { name: 'Maple Grove', estate: null },
        ],
      });
      expect((await get('villages?page=3&pageSize=1')).body).toMatchObject({
        total: 3,
        items: [{ name: 'Maple Grove' }],
      });
      expect((await get('estates')).body).toEqual({
        total: 1,
        items: [{ ...estate, villageCount: 2, adminCount: 0, adminInvites: [] }],
      });
    });

    it('refuses a name that is taken in the same place, and an empty one', async () => {
      const estateId = idIn(await post('estates', { name: 'Greenwoods Estate' }));
      const wc = await village('WC Village 3', estateId);
      await phase(wc, 'Phase 3A');

      const taken = [
        await post('estates', { name: 'Greenwoods Estate' }),
        await post('villages', { name: 'WC Village 3', estateId }),
        await post(`villages/${String(wc)}/phases`, { name: ' Phase 3A ' }),
        await post('estates', { name: ' ' }),
      ];

      expect(taken.map(({ status }) => status)).toEqual([400, 400, 400, 400]);
      expect(taken[2]?.body).toMatchObject({
        fields: [{ field: 'name', message: 'This village already has a phase with this name.' }],
      });
      // The same names somewhere else are fine.
      expect((await post('villages', { name: 'WC Village 3', estateId: null })).status).toBe(201);
    });

    it('refuses an estate and a village that do not exist, and a phase inside a phase', async () => {
      const phaseId = await phase(await village('Maple Grove'), 'Phase 1');

      expect(await post('villages', { name: 'Aspen', estateId: 999 })).toMatchObject({
        status: 400,
        body: { fields: [{ field: 'estateId' }] },
      });
      expect((await post('villages/999/phases', { name: 'Phase 1' })).status).toBe(404);
      expect((await post(`villages/${String(phaseId)}/phases`, { name: 'A' })).status).toBe(404);
    });

    it.each<MembershipRole>(['hoa_admin', 'security'])('is not for a %s', async (role) => {
      const areaId = await village('Maple Grove');
      const { cookie } = await signedInAs(testDatabase, testApp.auth, {
        name: 'Rico Santos',
        role,
        hoaId: mapleHoa.hoaId,
      });

      const answers = [
        await post('estates', { name: 'Mine' }, cookie),
        await post('villages', { name: 'Mine', estateId: null }, cookie),
        await post(`villages/${String(areaId)}/phases`, { name: 'Mine' }, cookie),
        await link(areaId, mapleHoa, cookie),
        await unlink(areaId, cookie),
        await get('estates', cookie),
        await get('villages', cookie),
        await get('areas/free', cookie),
      ];

      expect(answers.map(({ status }) => status)).toEqual(Array(8).fill(403));
      await expect(testDatabase.db.$count(areas)).resolves.toBe(1);
    });
  });

  describe('linking an HOA', () => {
    it('gives a whole village to one HOA, whose lots can then be in any phase of it', async () => {
      const maple = await village('Maple Grove');
      const one = await phase(maple, 'Phase 1');
      const two = await phase(maple, 'Phase 2');

      expect((await link(maple, mapleHoa)).status).toBe(204);

      expect((await get('villages')).body).toMatchObject({
        items: [{ hoa: { id: mapleHoa.hoaId, name: 'Maple HOA' }, phases: [{}, {}] }],
      });
      expect((await get('lots/areas', maria)).body).toEqual({
        total: 2,
        items: [
          { id: one, name: 'Maple Grove, Phase 1' },
          { id: two, name: 'Maple Grove, Phase 2' },
        ],
      });
      const [first, second] = mapleHoa.lotIds;
      expect((await saveLot(first, { name: 'Lot 1', areaId: one })).status).toBe(204);
      expect((await saveLot(second, { name: 'Lot 2', areaId: two })).status).toBe(204);
      expect(await areaIdsOfLots(mapleHoa)).toEqual([one, two]);
    });

    it('gives each HOA in one village its own phase only', async () => {
      const wc = await village('WC Village 3');
      const a = await phase(wc, 'Phase 3A');
      const b = await phase(wc, 'Phase 3B');
      await link(a, hoa3a);
      await link(b, mapleHoa);

      // The one place the lots can be, so they are there without being asked.
      expect(await areaIdsOfLots(hoa3a)).toEqual([a]);
      const refused = await saveLot(hoa3a.lotIds[0], { name: 'Lot 1', areaId: b }, liza);

      expect(refused).toMatchObject({ status: 400, body: { fields: [{ field: 'areaId' }] } });
      expect(await areaIdsOfLots(hoa3a)).toEqual([a]);
    });

    it('refuses an area that already belongs to an HOA, by itself or through its village', async () => {
      const wc = await village('WC Village 3');
      const a = await phase(wc, 'Phase 3A');
      const maple = await village('Maple Grove');
      const one = await phase(maple, 'Phase 1');
      await link(a, hoa3a);
      await link(maple, mapleHoa);

      const answers = [
        await link(a, mapleHoa),
        await link(wc, mapleHoa),
        await link(one, hoa3a),
        await link(maple, mapleHoa),
      ];

      expect(answers.map(({ status }) => status)).toEqual([409, 409, 409, 409]);
      expect(answers[0]?.body).toMatchObject({
        code: 'area_owned',
        message: 'This area already belongs to an HOA. Unlink it there first.',
      });
      await expect(testDatabase.across((tx) => tx.$count(hoaAreas))).resolves.toBe(2);
    });

    it('lets one of two links at the same moment win, in one village', async () => {
      const wc = await village('WC Village 3');
      const a = await phase(wc, 'Phase 3A');

      const answers = await Promise.all([link(wc, mapleHoa), link(a, hoa3a)]);

      expect(new Set(answers.map(({ status }) => status))).toEqual(new Set([204, 409]));
    });

    it('refuses an HOA or an area that does not exist', async () => {
      const maple = await village('Maple Grove');

      expect((await link(maple, { ...mapleHoa, hoaId: 999 })).status).toBe(400);
      expect((await link(999, mapleHoa)).status).toBe(404);
      expect((await unlink(maple)).status).toBe(404);
    });

    it('takes the lots out of an area that is unlinked, and puts them in the next one', async () => {
      const old = await village('WC-3A');
      const right = await phase(await village('WC Village 3'), 'Phase 3A');
      await link(old, hoa3a);
      expect(await areaIdsOfLots(hoa3a)).toEqual([old]);

      expect((await unlink(old)).status).toBe(204);
      expect(await areaIdsOfLots(hoa3a)).toEqual([null]);

      await link(right, hoa3a);
      expect(await areaIdsOfLots(hoa3a)).toEqual([right]);
    });

    it('lists the areas that can still be linked, and finds them by name', async () => {
      const estateId = idIn(await post('estates', { name: 'Greenwoods Estate' }));
      const wc = await village('WC Village 3', estateId);
      const a = await phase(wc, 'Phase 3A');
      const b = await phase(wc, 'Phase 3B');
      const maple = await village('Maple Grove');
      await phase(maple, 'Phase 1');
      await link(maple, mapleHoa);
      const estateName = 'Greenwoods Estate';
      const freePhases = [
        { id: a, name: 'WC Village 3, Phase 3A', estateName },
        { id: b, name: 'WC Village 3, Phase 3B', estateName },
      ];
      expect(await free()).toEqual({
        total: 3,
        items: [{ id: wc, name: 'WC Village 3', estateName }, ...freePhases],
      });

      await link(a, hoa3a);

      // The village is no longer free as a whole.
      expect(await free()).toEqual({ total: 1, items: [freePhases[1]] });
      expect(await free('greenwoods 3b')).toMatchObject({ total: 1 });
      expect(await free('maple')).toEqual({ total: 0, items: [] });
    });

    it('leaves other villages alone when one is added to the estate', async () => {
      const estateId = idIn(await post('estates', { name: 'Greenwoods Estate' }));
      const maple = await village('Maple Grove', estateId);
      await link(maple, mapleHoa);

      await link(await village('Woodcrest', estateId), hoa3a);

      expect(await areaIdsOfLots(mapleHoa)).toEqual([maple, maple]);
      expect((await get('lots/areas', maria)).body).toMatchObject({ total: 1 });
    });
  });

  describe("an HOA Admin's lots", () => {
    it('asks for a phase once the village has phases, and shows which lots need one', async () => {
      const maple = await village('Maple Grove');
      await link(maple, mapleHoa);
      expect((await get('lots', maria)).body).toMatchObject({
        items: [{ area: { id: maple, name: 'Maple Grove' } }, {}],
      });

      const one = await phase(maple, 'Phase 1');
      await phase(maple, 'Phase 2');

      expect((await get('lots', maria)).body).toMatchObject({
        items: [{ area: null }, { area: null }],
      });
      const asked = {
        fields: [{ field: 'areaId', message: 'Pick the village or phase this lot is in.' }],
      };
      expect(await post('lots', { name: 'Lot 3' }, maria)).toMatchObject({
        status: 400,
        body: asked,
      });
      expect(await saveLot(mapleHoa.lotIds[0], { name: 'Lot 1' })).toMatchObject({
        status: 400,
        body: asked,
      });
      expect((await saveLot(mapleHoa.lotIds[0], { name: 'Lot 1', areaId: maple })).status).toBe(
        400,
      );
      expect(await post('lots', { name: 'Lot 3', areaId: one }, maria)).toMatchObject({
        status: 201,
        body: { name: 'Lot 3', area: { id: one, name: 'Maple Grove, Phase 1' } },
      });
      // A lot that has its phase keeps it when only its name changes.
      const lotId = idIn(await post('lots', { name: 'Lot 4', areaId: one }, maria));
      expect((await saveLot(lotId, { name: 'Lot 5' })).status).toBe(204);
      expect(await areaIdsOfLots(mapleHoa)).toEqual([maple, maple, one, one]);
    });

    it('need no area while the HOA has none', async () => {
      expect(await post('lots', { name: 'Lot 3' }, maria)).toMatchObject({
        status: 201,
        body: { area: null },
      });
      expect((await post('lots', { name: 'Lot 4', areaId: 1 }, maria)).status).toBe(400);
    });
  });

  describe('deleting what is not used', () => {
    it('deletes an empty phase, village and estate, and records each', async () => {
      const estateId = idIn(await post('estates', { name: 'Greenwoods Estate' }));
      await post(`estates/${String(estateId)}/admin-invites`, { email: 'rosa@hoa-hub.test' });
      const maple = await village('Maple Grove', estateId);
      const first = await phase(maple, 'Phase 1');

      expect((await remove(`areas/${String(first)}`)).status).toBe(204);
      expect((await remove(`areas/${String(maple)}`)).status).toBe(204);
      expect((await remove(`estates/${String(estateId)}`)).status).toBe(204);

      expect((await get('villages')).body).toMatchObject({ total: 0 });
      expect((await get('estates')).body).toMatchObject({ total: 0 });
      const trail = await testDatabase.across((tx) =>
        tx
          .select({ action: auditEntries.action, details: auditEntries.details })
          .from(auditEntries)
          .where(sql`${auditEntries.action} LIKE '%_deleted'`)
          .orderBy(asc(auditEntries.id)),
      );
      expect(trail).toEqual([
        { action: 'phase_deleted', details: { area: 'Maple Grove, Phase 1' } },
        { action: 'village_deleted', details: { area: 'Maple Grove' } },
        { action: 'estate_deleted', details: { area: 'Greenwoods Estate' } },
      ]);
      // Its name can be used again.
      expect((await post('estates', { name: 'Greenwoods Estate' })).status).toBe(201);
    });

    it('refuses an estate with a village or an admin, and keeps its invites', async () => {
      const estateId = idIn(await post('estates', { name: 'Greenwoods Estate' }));
      const invites = `estates/${String(estateId)}/admin-invites`;
      await post(invites, { email: 'rosa@hoa-hub.test' });
      const maple = await village('Maple Grove', estateId);
      const inUse = { status: 409, body: { code: 'in_use' } };

      expect(await remove(`estates/${String(estateId)}`)).toMatchObject(inUse);
      expect((await get('estates')).body).toMatchObject({
        items: [{ adminInvites: [{ email: 'rosa@hoa-hub.test' }] }],
      });

      await remove(`areas/${String(maple)}`);
      await signedInAs(testDatabase, testApp.auth, {
        name: 'Rosa Diaz',
        role: 'estate_admin',
        estateId,
      });
      expect(await remove(`estates/${String(estateId)}`)).toMatchObject(inUse);
    });

    it('refuses a village with a phase, and an area with an HOA', async () => {
      const maple = await village('Maple Grove');
      const first = await phase(maple, 'Phase 1');
      const inUse = { status: 409, body: { code: 'in_use' } };
      expect(await remove(`areas/${String(maple)}`)).toMatchObject(inUse);

      await link(maple, mapleHoa);
      expect(await remove(`areas/${String(first)}`)).toMatchObject(inUse);
      await unlink(maple);
      await link(first, mapleHoa);
      expect(await remove(`areas/${String(first)}`)).toMatchObject(inUse);
      await unlink(first);

      expect((await remove(`areas/${String(first)}`)).status).toBe(204);
    });

    it('is only for a Product Owner, and says "not found" for what is gone', async () => {
      const estateId = idIn(await post('estates', { name: 'Greenwoods Estate' }));
      const maple = await village('Maple Grove');
      for (const path of [`estates/${String(estateId)}`, `areas/${String(maple)}`]) {
        expect((await remove(path, maria)).status).toBe(403);
        expect((await remove(path)).status).toBe(204);
        expect((await remove(path)).status).toBe(404);
      }
    });
  });

  it("records every change, in the HOA's own audit trail when it is about one", async () => {
    const estateId = idIn(await post('estates', { name: 'Greenwoods Estate' }));
    const maple = await village('Maple Grove', estateId);
    await link(maple, mapleHoa);
    await phase(maple, 'Phase 1');
    await unlink(maple);

    const trail = (await get('audit-trail', maria)).body;
    const bySam = { actorName: 'Sam Navarro', actorIsSupport: true };
    expect(trail).toMatchObject({
      total: 3,
      items: [
        { ...bySam, action: 'area_unlinked', details: { area: 'Maple Grove' } },
        { ...bySam, action: 'phase_created', details: { area: 'Maple Grove, Phase 1' } },
        { ...bySam, action: 'area_linked', details: { area: 'Maple Grove' } },
      ],
    });
    expect((await get('audit-trail', liza)).body).toMatchObject({ total: 0 });
    const noHoa = await testDatabase.across((tx) =>
      tx
        .select({ action: auditEntries.action, details: auditEntries.details })
        .from(auditEntries)
        .where(sql`${auditEntries.hoaId} IS NULL`)
        .orderBy(asc(auditEntries.id)),
    );
    expect(noHoa).toEqual([
      { action: 'estate_created', details: { area: 'Greenwoods Estate' } },
      { action: 'village_created', details: { area: 'Maple Grove' } },
    ]);
  });

  it('gives every HOA from before one village, with its lots in it', async () => {
    const migration = await readFile(
      new URL('../../drizzle/0023_add_estates_and_areas.sql', import.meta.url),
      'utf8',
    );
    const fill = migration
      .split('--> statement-breakpoint')
      .find((step) => step.includes('WITH "numbered"'));

    await testDatabase.across((tx) => tx.execute(sql.raw(fill ?? '')));

    expect((await get('villages')).body).toMatchObject({
      total: 2,
      items: [
        { name: 'Maple HOA', estate: null, hoa: { id: mapleHoa.hoaId }, phases: [] },
        { name: 'WC-3A', estate: null, hoa: { id: hoa3a.hoaId }, phases: [] },
      ],
    });
    expect((await get('lots', liza)).body).toMatchObject({ items: [{ area: { name: 'WC-3A' } }] });
    // The next village gets an id of its own.
    expect((await post('villages', { name: 'Aspen', estateId: null })).status).toBe(201);
  });

  describe('in the lists of an HOA Admin', () => {
    it('keeps the lots and the people of a phase together, after what still needs one', async () => {
      const maple = await village('Maple Grove');
      await link(maple, mapleHoa);
      const phase10 = await phase(maple, 'Phase 10');
      const phase2 = await phase(maple, 'Phase 2');
      await post('lots', { name: 'Lot 3', areaId: phase10 }, maria);
      await post('lots', { name: 'Lot 9', areaId: phase2 }, maria);
      const [lot1] = mapleHoa.lotIds;
      const [lot3, lot9] = await testDatabase.across((tx) =>
        tx
          .select({ id: lots.id })
          .from(lots)
          .where(and(eq(lots.hoaId, mapleHoa.hoaId), inArray(lots.name, ['Lot 3', 'Lot 9'])))
          .orderBy(asc(lots.name)),
      );
      for (const [name, lot] of [
        ['Ana Reyes', lot3?.id],
        ['Ben Santos', lot9?.id],
        ['Tess Garcia', lot1],
      ] as const) {
        await signedInAs(testDatabase, testApp.auth, {
          name,
          role: 'hoa_member',
          hoaId: mapleHoa.hoaId,
          lotId: lot ?? 0,
        });
      }

      expect((await get('lots', maria)).body).toMatchObject({
        items: [
          { name: 'Lot 1', area: null },
          { name: 'Lot 2', area: null },
          { name: 'Lot 9', area: { name: 'Maple Grove, Phase 2' } },
          { name: 'Lot 3', area: { name: 'Maple Grove, Phase 10' } },
        ],
      });
      expect((await get('members', maria)).body).toMatchObject({
        items: [
          { name: 'Tess Garcia', area: null },
          { name: 'Ben Santos', area: { name: 'Maple Grove, Phase 2' } },
          { name: 'Ana Reyes', area: { name: 'Maple Grove, Phase 10' } },
        ],
      });
    });
  });
});
