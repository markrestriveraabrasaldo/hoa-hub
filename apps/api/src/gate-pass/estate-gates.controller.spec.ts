import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAccount, signInCookie, TEST_PASSWORD, trustBrowser } from '../../test/accounts.js';
import { createHoa, signedInAs, type TestHoa } from '../../test/hoas.js';
import { type Answer, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import {
  accounts,
  areas,
  auditEntries,
  type EstateRole,
  estates,
  hoaAreas,
  type HoaRole,
  memberships,
  sessions,
} from '../auth/auth.schema.js';
import { runInEstate } from '../auth/hoa-scope.js';
import { gates } from './gate-pass.schema.js';

const testDatabase = openTestDatabase();
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

async function estate(name: string): Promise<number> {
  const [row] = await testDatabase.db
    .insert(estates)
    .values({ name })
    .returning({ id: estates.id });
  return row?.id ?? 0;
}

async function area(
  name: string,
  where: { readonly estateId?: number; readonly parentId?: number },
): Promise<number> {
  const [row] = await testDatabase.db
    .insert(areas)
    .values({ kind: where.parentId === undefined ? 'village' : 'phase', name, ...where })
    .returning({ id: areas.id });
  return row?.id ?? 0;
}

/** The id in an answer, or of the item with this name or email in a list. */
function idAt({ body }: Answer, called?: string): number {
  const found =
    typeof body === 'object' && body !== null && 'items' in body && Array.isArray(body.items)
      ? (body.items.find(
          (item: { name?: unknown; email?: unknown }) =>
            item.name === called || item.email === called,
        ) as unknown)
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

describe('an estate, its admins, gates and guards', () => {
  let testApp: TestApp;
  let greenwoods: number;
  let otherEstate: number;
  let hoa3a: TestHoa;
  /** In Greenwoods Estate: Aspen, and WC Village 3 with phases 3A and 3B. */
  let aspen: number;
  let wc: number;
  let phase3a: number;
  let phase3b: number;
  let elsewhere: number;
  /** Cookies: the estate's admin and guard, and the admin and guard of the HOA WC-3A. */
  let rosa: string;
  let nilo: string;
  let liza: string;
  let ben: string;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    greenwoods = await estate('Greenwoods Estate');
    otherEstate = await estate('Lakeside Estate');
    aspen = await area('Aspen', { estateId: greenwoods });
    wc = await area('WC Village 3', { estateId: greenwoods });
    phase3a = await area('Phase 3A', { parentId: wc });
    phase3b = await area('Phase 3B', { parentId: wc });
    elsewhere = await area('Maple Grove', { estateId: otherEstate });
    hoa3a = await createHoa(testDatabase, 'WC-3A', ['Lot 1']);
    await testDatabase.across((tx) =>
      tx.insert(hoaAreas).values({ hoaId: hoa3a.hoaId, areaId: phase3a }),
    );
    rosa = await inEstate('Rosa Garcia', 'estate_admin');
    nilo = await inEstate('Nilo Garcia', 'security');
    liza = await inHoa('Liza Tan', 'hoa_admin');
    ben = await inHoa('Ben Aquino', 'security');
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  async function inEstate(name: string, role: EstateRole, estateId = greenwoods): Promise<string> {
    return (await signedInAs(testDatabase, testApp.auth, { name, role, estateId })).cookie;
  }

  async function inHoa(name: string, role: HoaRole): Promise<string> {
    const place = { hoaId: hoa3a.hoaId };
    return (await signedInAs(testDatabase, testApp.auth, { name, role, ...place })).cookie;
  }

  async function productOwner(): Promise<string> {
    const { email } = await createAccount(testApp.auth, testDatabase.db, 'Sam Navarro', {
      productOwner: true,
    });
    return signInCookie(testApp.auth, email);
  }

  function send(method: Method, path: string, cookie: string, body?: object): Promise<Answer> {
    return testApp.send(method, path, { cookie, ...(body === undefined ? {} : { body }) });
  }

  async function guardId(name: string, cookie = rosa): Promise<number> {
    return idAt(await send('GET', 'gates/guards', cookie), name);
  }

  const outer = { name: 'East Outer Gate', kind: 'outer', guardIds: [] };

  async function outerGate(guardIds: readonly number[] = []): Promise<number> {
    const body = { ...outer, areaIds: [aspen, wc], guardIds };
    return idAt(await send('POST', 'gates', rosa, body));
  }

  /** WC-3A's own gate, for its phase. */
  async function villageGate(): Promise<number> {
    const body = { name: 'North Gate', areaIds: [phase3a], guardIds: [] };
    return idAt(await send('POST', 'gates', liza, body));
  }

  describe('its gates', () => {
    it('are an outer gate for its villages, and one shared by several HOAs', async () => {
      const niloId = await guardId('Nilo Garcia');
      await outerGate([niloId]);
      const shared = {
        name: 'WC Shared Gate',
        kind: 'village',
        areaIds: [phase3a, phase3b],
        guardIds: [],
      };
      expect((await send('POST', 'gates', rosa, shared)).status).toBe(201);

      expect((await send('GET', 'gates', rosa)).body).toMatchObject({
        total: 2,
        items: [
          {
            name: 'East Outer Gate',
            kind: 'outer',
            areas: [{ name: 'Aspen' }, { name: 'WC Village 3' }],
            guards: [{ id: niloId, name: 'Nilo Garcia' }],
          },
          {
            name: 'WC Shared Gate',
            kind: 'village',
            areas: [{ name: 'WC Village 3, Phase 3A' }, { name: 'WC Village 3, Phase 3B' }],
          },
        ],
      });
      expect((await send('GET', 'gates/areas', rosa)).body).toMatchObject({ total: 4 });
    });

    it('cannot cover a village outside the estate, and must say their kind', async () => {
      const refused = await send('POST', 'gates', rosa, { ...outer, areaIds: [aspen, elsewhere] });
      const { kind: _, ...noKind } = outer;

      expect(refused).toMatchObject({
        status: 400,
        body: {
          fields: [{ field: 'areaIds', message: 'A gate can only cover areas in your estate.' }],
        },
      });
      expect(await send('POST', 'gates', rosa, { ...noKind, areaIds: [aspen] })).toMatchObject({
        status: 400,
        body: { fields: [{ field: 'kind' }] },
      });
      await expect(testDatabase.across((tx) => tx.$count(gates))).resolves.toBe(0);
    });

    it('are the only outer ones: an HOA cannot make one', async () => {
      expect(await send('POST', 'gates', liza, { ...outer, areaIds: [phase3a] })).toMatchObject({
        status: 400,
        body: { fields: [{ field: 'kind', message: 'Only an estate can have an outer gate.' }] },
      });
    });

    it("do not include an HOA's gate, which the estate cannot see or change", async () => {
      const id = await villageGate();
      const mine = { ...outer, areaIds: [aspen] };

      expect((await send('PUT', `gates/${String(id)}`, rosa, mine)).status).toBe(404);
      expect((await send('GET', 'gates', rosa)).body).toMatchObject({ items: [], total: 0 });
      expect((await send('GET', 'gates', liza)).body).toMatchObject({
        items: [{ name: 'North Gate', kind: 'village' }],
      });
    });

    it('are out of reach for an HOA and for another estate', async () => {
      const path = `gates/${String(await outerGate())}`;
      const luis = await inEstate('Luis Cruz', 'estate_admin', otherEstate);
      const body = { ...outer, areaIds: [elsewhere] };

      expect((await send('PUT', path, luis, body)).status).toBe(404);
      expect((await send('GET', 'gates', luis)).body).toMatchObject({ items: [], total: 0 });
      const { kind: _, ...own } = { ...outer, areaIds: [phase3a] };
      expect((await send('PUT', path, liza, own)).status).toBe(404);
    });

    it("only have the estate's own guards", async () => {
      const benId = await guardId('Ben Aquino', liza);
      const body = { ...outer, areaIds: [aspen], guardIds: [benId] };

      expect(await send('POST', 'gates', rosa, body)).toMatchObject({
        status: 400,
        body: { fields: [{ field: 'guardIds' }] },
      });
      expect((await send('GET', 'gates/guards', rosa)).body).toMatchObject({
        total: 1,
        items: [{ name: 'Nilo Garcia' }],
      });
    });

    it("write to the estate's audit trail, and to no HOA's", async () => {
      const id = await outerGate([await guardId('Nilo Garcia')]);
      const change = { ...outer, kind: 'village', areaIds: [aspen, wc] };
      expect((await send('PUT', `gates/${String(id)}`, rosa, change)).status).toBe(204);

      expect((await send('GET', 'audit-trail', rosa)).body).toMatchObject({
        total: 5,
        items: [
          { action: 'guard_unassigned', personName: 'Nilo Garcia' },
          { action: 'gate_kind_changed', details: { gate: 'East Outer Gate', kind: 'village' } },
          { action: 'guard_assigned', personName: 'Nilo Garcia' },
          { action: 'gate_coverage_changed', details: { added: ['Aspen', 'WC Village 3'] } },
          { action: 'gate_created', actorName: 'Rosa Garcia' },
        ],
      });
      expect((await send('GET', 'audit-trail', liza)).body).toEqual({ items: [], total: 0 });
    });
  });

  describe('its guard', () => {
    it('goes on duty at an outer gate, and not at a gate of an HOA', async () => {
      const id = await outerGate([await guardId('Nilo Garcia')]);
      const northId = await villageGate();

      expect((await send('PUT', 'gate-duty', nilo, { gateId: id })).status).toBe(204);
      expect((await send('PUT', 'gate-duty', nilo, { gateId: northId })).status).toBe(404);
      expect((await send('GET', 'gate-duty', nilo)).body).toMatchObject({
        gateId: id,
        gates: [{ name: 'East Outer Gate', kind: 'outer' }],
      });
      expect((await send('PUT', 'gate-duty', ben, { gateId: id })).status).toBe(404);
    });

    it("sees their own details, and nothing of an HOA's", async () => {
      expect((await send('GET', 'members/own', nilo)).body).toMatchObject({
        name: 'Nilo Garcia',
        role: 'security',
        lotName: null,
      });
      const benId = await guardId('Ben Aquino', liza);

      const answers = [
        await send('GET', `members/${String(benId)}`, nilo),
        await send('GET', `hoas/${String(hoa3a.hoaId)}/map`, nilo),
        await send('GET', 'gates', nilo),
        await send('GET', 'members', nilo),
      ];

      // The last two are for an Estate Admin, so they exist, but not for a guard.
      expect(answers.map(({ status }) => status)).toEqual([404, 404, 403, 403]);
    });
  });

  describe('its admin', () => {
    it('is told apart from an HOA Admin when they sign in', async () => {
      expect((await send('GET', 'auth/me', rosa)).body).toEqual({
        isProductOwner: false,
        membership: null,
        estate: { estateName: 'Greenwoods Estate', role: 'estate_admin' },
        codeStep: null,
        places: [],
      });
      expect((await send('GET', 'auth/me', liza)).body).toMatchObject({ estate: null });
    });

    it("finds no HOA's members, lots, dues, payments, requests or map", async () => {
      const benId = await guardId('Ben Aquino', liza);
      const paths = [
        `hoas/${String(hoa3a.hoaId)}/members`,
        `members/${String(benId)}`,
        'member-requests',
        'join-link',
        'lots',
        'lots/areas',
        'lot-balances',
        'dues-settings',
        'payment-reviews',
        'payment-report',
        `hoas/${String(hoa3a.hoaId)}/map`,
        'hoas',
        'estates',
        'villages',
      ];

      const answers = await Promise.all(paths.map((path) => send('GET', path, rosa)));

      expect(answers.map(({ status }) => status)).toEqual(paths.map(() => 404));
      // The two lists they share with HOA Admins hold only the estate's people.
      expect((await send('GET', 'members?group=residents', rosa)).body).toMatchObject({ total: 0 });
      expect((await send('GET', 'members?group=guards_and_admins', rosa)).body).toMatchObject({
        total: 2,
        items: [
          { name: 'Rosa Garcia', role: 'estate_admin', isYou: true },
          { name: 'Nilo Garcia' },
        ],
      });
    });

    it('cannot remove someone from an HOA, or set up areas', async () => {
      const benId = await guardId('Ben Aquino', liza);

      const answers = [
        await send('POST', `members/${String(benId)}/remove`, rosa),
        await send('POST', 'estates', rosa, { name: 'Mine' }),
        await send('POST', 'villages', rosa, { name: 'Mine', estateId: greenwoods }),
        await send('PUT', `areas/${String(aspen)}/hoa`, rosa, { hoaId: hoa3a.hoaId }),
      ];

      expect(answers.map(({ status }) => status)).toEqual([404, 404, 404, 404]);
      expect((await send('GET', 'auth/me', ben)).status).toBe(200);
    });

    it('invites a guard, who joins the estate and no HOA', async () => {
      const email = 'carlo.diaz@hoa-hub.test';
      expect((await send('POST', 'invites', rosa, { email, role: 'security' })).status).toBe(204);
      expect((await send('GET', 'invites', rosa)).body).toMatchObject({ items: [{ email }] });
      expect((await send('GET', 'invites', liza)).body).toMatchObject({ total: 0 });

      await accept(email, 'Carlo Diaz', 'Greenwoods Estate', 'security');

      const [place] = await testDatabase.across((tx) =>
        tx.select().from(memberships).orderBy(memberships.id).offset(4),
      );
      expect(place).toMatchObject({ estateId: greenwoods, hoaId: null, role: 'security' });
      await expect(guardId('Carlo Diaz')).resolves.toBe(place?.id);
    });

    it('invites another Estate Admin, and never an HOA Admin', async () => {
      const email = 'carlo.diaz@hoa-hub.test';
      const asked = (cookie: string, role: string) =>
        send('POST', 'invites', cookie, { email, role });

      expect(await asked(rosa, 'hoa_admin')).toMatchObject({
        status: 400,
        body: { fields: [{ field: 'role' }] },
      });
      expect((await asked(liza, 'estate_admin')).status).toBe(400);
      expect((await asked(nilo, 'security')).status).toBe(403);
      expect((await asked(rosa, 'estate_admin')).status).toBe(204);
      // One open invite per email: the same again within a minute is refused.
      expect((await asked(rosa, 'estate_admin')).status).toBe(429);
    });

    it('removes a guard, who is signed out and can come back only to this estate', async () => {
      const niloId = await guardId('Nilo Garcia');
      expect((await send('POST', `members/${String(niloId)}/remove`, rosa)).status).toBe(204);
      expect((await send('GET', 'gate-duty', nilo)).status).toBe(401);
      expect((await send('GET', 'gates/guards', rosa)).body).toMatchObject({ total: 0 });

      const email = 'nilo.garcia@hoa-hub.test';
      await send('POST', 'invites', liza, { email, role: 'security' });
      expect((await tryAccept(email, 'Nilo Garcia')).status).toBe(409);
      await send('POST', 'invites', rosa, { email, role: 'security' });
      await accept(email, 'Nilo Garcia', 'Greenwoods Estate', 'security');
      await expect(guardId('Nilo Garcia')).resolves.not.toBe(niloId);
    });

    it('erases the details of a guard once they are removed, and leaves the history', async () => {
      const niloId = await guardId('Nilo Garcia');
      const erase = () => send('POST', `members/${String(niloId)}/erase`, rosa);
      expect(await erase()).toMatchObject({ status: 409, body: { code: 'not_removed' } });
      await send('POST', `members/${String(niloId)}/remove`, rosa);

      expect((await erase()).status).toBe(204);
      expect((await erase()).status).toBe(204);

      expect((await send('GET', 'members?group=removed', rosa)).body).toMatchObject({
        total: 1,
        items: [{ name: 'Former guard', email: null, phone: null, erased: true }],
      });
      const { body } = await send('GET', 'audit-trail', rosa);
      expect(body).toMatchObject({
        total: 2,
        items: [
          { action: 'details_erased', actorName: 'Rosa Garcia', personName: 'Former guard' },
          { action: 'member_removed', personName: 'Former guard' },
        ],
      });
      expect(JSON.stringify(body)).not.toContain('Nilo');
    });

    it('cannot erase someone an HOA or another estate removed', async () => {
      const luis = await inEstate('Luis Cruz', 'estate_admin', otherEstate);
      await inEstate('Carlo Diaz', 'security', otherEstate);
      const benId = await guardId('Ben Aquino', liza);
      const carloId = await guardId('Carlo Diaz', luis);
      await send('POST', `members/${String(benId)}/remove`, liza);
      await send('POST', `members/${String(carloId)}/remove`, luis);

      for (const id of [benId, carloId]) {
        expect((await send('POST', `members/${String(id)}/erase`, rosa)).status).toBe(404);
      }
      expect((await send('GET', 'members?group=removed', liza)).body).toMatchObject({
        items: [{ name: 'Ben Aquino', erased: false }],
      });
    });

    it('cannot be removed while they are the only one', async () => {
      const rosaId = idAt(
        await send('GET', 'members?group=guards_and_admins', rosa),
        'Rosa Garcia',
      );
      expect(await send('POST', `members/${String(rosaId)}/remove`, rosa)).toMatchObject({
        status: 409,
        body: { code: 'last_admin' },
      });

      await inEstate('Luis Cruz', 'estate_admin');
      expect((await send('POST', `members/${String(rosaId)}/remove`, rosa)).status).toBe(204);
    });

    it('is signed out after 12 idle hours, and the guard is not', async () => {
      await testDatabase.db
        .update(sessions)
        .set({ updatedAt: new Date(Date.now() - 13 * 60 * 60 * 1000) });

      expect((await send('GET', 'auth/me', rosa)).status).toBe(401);
      expect((await send('GET', 'auth/me', nilo)).status).toBe(200);
    });

    it("has a lockout written to the estate's audit trail", async () => {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await testApp.send('POST', 'auth/sign-in', {
          body: { email: 'nilo.garcia@hoa-hub.test', password: 'wrong-password' },
        });
      }

      expect((await send('GET', 'audit-trail', rosa)).body).toMatchObject({
        total: 1,
        items: [{ action: 'account_locked_out', personName: 'Nilo Garcia' }],
      });
    });
  });

  describe('its first admin', () => {
    const email = 'carlo.diaz@hoa-hub.test';

    it('is invited by a Product Owner, who sees whether they answered', async () => {
      const sam = await productOwner();
      const path = `estates/${String(otherEstate)}/admin-invites`;
      expect((await send('POST', path, sam, { email })).status).toBe(204);
      expect((await send('GET', 'estates', sam)).body).toMatchObject({
        items: [
          { name: 'Greenwoods Estate', villageCount: 2, adminCount: 1, adminInvites: [] },
          {
            name: 'Lakeside Estate',
            villageCount: 1,
            adminCount: 0,
            adminInvites: [{ email, role: 'estate_admin', expired: false, emailSent: true }],
          },
        ],
      });

      await accept(email, 'Carlo Diaz', 'Lakeside Estate', 'estate_admin');

      expect((await send('GET', 'estates', sam)).body).toMatchObject({
        items: [{}, { adminCount: 1, adminInvites: [] }],
      });
      await testDatabase.db.transaction(async (tx) => {
        const [carlo] = await tx.select().from(accounts).where(eq(accounts.email, email));
        await trustBrowser(tx, carlo?.id ?? 0);
      });
      const cookie = await signInCookie(testApp.auth, email);
      expect((await send('GET', 'gates/areas', cookie)).body).toMatchObject({
        items: [{ id: elsewhere, name: 'Maple Grove' }],
      });
    });

    it('is invited by nobody else, and to no estate that does not exist', async () => {
      const path = `estates/${String(greenwoods)}/admin-invites`;

      expect((await send('POST', path, liza, { email })).status).toBe(403);
      expect((await send('POST', path, rosa, { email })).status).toBe(404);
      const missing = await send('POST', 'estates/999/admin-invites', await productOwner(), {
        email,
      });
      expect(missing.status).toBe(404);
    });
  });

  it("is a scope of its own: the database hides every HOA's rows in it", async () => {
    await villageGate();
    await testDatabase.across((tx) =>
      tx.insert(auditEntries).values({ action: 'account_locked_out', targetType: 'account' }),
    );

    const seen = await runInEstate(testDatabase.db, greenwoods, async ({ tx }) => ({
      people: await tx.select({ estateId: memberships.estateId }).from(memberships),
      gates: await tx.$count(gates),
      linked: await tx.$count(hoaAreas),
      trail: await tx.$count(auditEntries),
      moved: await tx
        .update(memberships)
        .set({ role: 'security' })
        .where(eq(memberships.hoaId, hoa3a.hoaId))
        .returning({ id: memberships.id }),
    }));

    expect(seen).toEqual({
      people: [{ estateId: greenwoods }, { estateId: greenwoods }],
      gates: 0,
      linked: 0,
      trail: 0,
      moved: [],
    });
  });

  function tryAccept(email: string, name: string): Promise<Answer> {
    const text = testApp.emails.sent.findLast(({ to }) => to === email)?.text ?? '';
    const token = /#token=(\S+)/.exec(text)?.[1];
    return testApp.send('POST', 'invites/accept', {
      body: { token, name, password: TEST_PASSWORD },
    });
  }

  /** Opens the newest invite sent to this address, checks what it says, and accepts it. */
  async function accept(
    email: string,
    name: string,
    organisation: string,
    role: string,
  ): Promise<void> {
    const text = testApp.emails.sent.findLast(({ to }) => to === email)?.text ?? '';
    const token = /#token=(\S+)/.exec(text)?.[1];
    const shown = await testApp.send('POST', 'invites/look-up', { body: { token } });
    expect(shown.body).toEqual({ organisation, role, email, accept: 'new_password' });
    expect((await tryAccept(email, name)).status).toBe(204);
  }
});
