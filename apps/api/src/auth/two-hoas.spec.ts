import { asc, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { TEST_AUTH_SECRET, TRUSTED_COOKIE } from '../../test/accounts.js';
import { type Answer, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { SEED_PASSWORD, TWO_SEED_HOAS } from '../seed/seed-data.js';
import { seedDatabase } from '../seed/seed-database.js';
import { accounts, auditEntries, hoas, invites, lots, memberships } from './auth.schema.js';

/** The rows of one seeded HOA that someone could try to reach by id. */
interface Village {
  readonly hoaId: number;
  readonly joinCode: string;
  readonly lotId: number;
  readonly adminId: number;
  readonly guardId: number;
  readonly memberId: number;
  readonly pendingId: number;
}

/** Everybody in WC-3A, and the HOA itself. None of it may ever reach Greenfield. */
const WC_VILLAGE_DATA = /WC Village|Liza|Aquino|Lopez|Ana Cruz|Ana\.Cruz|Tess/i;
const NOT_AN_ID = 999_999;

const listSchema = z.object({
  items: z.array(z.looseObject({ id: z.number(), name: z.string().optional() })),
  total: z.number(),
});

const testDatabase = openTestDatabase();

function villageNamed(name: string): Promise<Village> {
  return testDatabase.across(async (tx) => {
    const [hoa] = await tx.select().from(hoas).where(eq(hoas.name, name));
    const hoaId = hoa?.id ?? 0;
    const [lot] = await tx.select().from(lots).where(eq(lots.hoaId, hoaId)).orderBy(asc(lots.id));
    const places = await tx.select().from(memberships).where(eq(memberships.hoaId, hoaId));
    const idOf = (role: string, status = 'active'): number =>
      places.find((place) => place.role === role && place.status === status)?.id ?? 0;
    return {
      hoaId,
      joinCode: hoa?.joinCode ?? '',
      lotId: lot?.id ?? 0,
      adminId: idOf('hoa_admin'),
      guardId: idOf('security'),
      memberId: idOf('hoa_member'),
      pendingId: idOf('hoa_member', 'pending'),
    };
  });
}

/** Everything the database holds about one HOA. */
function everythingIn(hoaId: number): Promise<unknown> {
  return testDatabase.across(async (tx) => ({
    hoa: await tx.select().from(hoas).where(eq(hoas.id, hoaId)),
    lots: await tx.select().from(lots).where(eq(lots.hoaId, hoaId)).orderBy(asc(lots.id)),
    memberships: await tx
      .select()
      .from(memberships)
      .where(eq(memberships.hoaId, hoaId))
      .orderBy(asc(memberships.id)),
    people: await tx
      .select({
        id: accounts.id,
        name: accounts.name,
        email: accounts.email,
        phone: accounts.phone,
      })
      .from(accounts)
      .innerJoin(memberships, eq(memberships.accountId, accounts.id))
      .where(eq(memberships.hoaId, hoaId))
      .orderBy(asc(accounts.id)),
    invites: await tx.select().from(invites).where(eq(invites.hoaId, hoaId)),
    audit: await tx.select().from(auditEntries).where(eq(auditEntries.hoaId, hoaId)),
  }));
}

/** The integration check of add-auth: the two seeded HOAs, side by side. */
describe('two HOAs side by side', () => {
  let testApp: TestApp;
  let greenfield: Village;
  let wcVillage: Village;
  let maria: string;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    testApp.emails.sent.length = 0;
    await seedDatabase(testDatabase.db, testApp.files, {
      hoas: TWO_SEED_HOAS,
      authSecret: TEST_AUTH_SECRET,
    });
    greenfield = await villageNamed('Greenfield Village');
    wcVillage = await villageNamed('WC-3A');
    maria = await signedIn('maria.lim@hoa-hub.test');
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  const get = (path: string, cookie: string): Promise<Answer> =>
    testApp.send('GET', path, { cookie });
  const post = (path: string, cookie?: string, body?: object): Promise<Answer> =>
    testApp.send('POST', path, {
      ...(cookie === undefined ? {} : { cookie }),
      ...(body === undefined ? {} : { body }),
    });

  const patch = (path: string, body: object): Promise<Answer> =>
    testApp.send('PATCH', path, { cookie: maria, body });

  /** The cookie of a seeded person, signed in the way the PWA does it. */
  async function signedIn(email: string): Promise<string> {
    const answer = await post('auth/sign-in', undefined, { email, password: SEED_PASSWORD });
    expect(answer.status).toBe(204);
    // A browser that the seeded admins trust.
    return `${answer.cookie}; ${TRUSTED_COOKIE}`;
  }

  it('takes a resident from sign-up to removal, and out of the other HOA all the way', async () => {
    const before = await everythingIn(wcVillage.hoaId);
    const email = 'carla.reyes@hoa-hub.test';
    const password = 'a-made-up-password';
    const signIn = (): Promise<Answer> => post('auth/sign-in', undefined, { email, password });

    // Signs up, and verifies the email.
    const signUp = { name: 'Carla Reyes', email, password, residency: 'tenant' };
    const join = `join/${greenfield.joinCode}/sign-up`;
    expect((await post(join, undefined, { ...signUp, lotId: wcVillage.lotId })).status).toBe(400);
    expect((await post(join, undefined, { ...signUp, lotId: greenfield.lotId })).status).toBe(204);
    const token = await vi.waitFor(() => {
      const found = /#token=([\w-]+)/.exec(testApp.emails.sentTo(email).at(-1)?.text ?? '')?.[1];
      expect(found).toBeDefined();
      return found;
    });
    expect((await post('auth/verify-email', undefined, { token })).status).toBe(204);

    // Waits: signed in, but in no HOA yet.
    const waiting = await signIn();
    expect(waiting.status).toBe(204);
    expect((await get('members/own', waiting.cookie)).status).toBe(403);

    // Only the admin of the HOA they asked to join sees the request and can approve it.
    const liza = await signedIn('liza.tan@hoa-hub.test');
    const requests = listSchema.parse((await get('member-requests', maria)).body).items;
    const requestId = requests.find(({ name }) => name === 'Carla Reyes')?.id ?? 0;
    expect(requestId).toBeGreaterThan(0);
    expect(JSON.stringify((await get('member-requests', liza)).body)).not.toContain('Carla');
    expect((await post(`member-requests/${String(requestId)}/approve`, liza)).status).toBe(404);
    expect((await post(`member-requests/${String(requestId)}/approve`, maria)).status).toBe(200);

    // In, and still outside the other HOA.
    const { cookie } = await signIn();
    expect((await get('members/own', cookie)).body).toMatchObject({ name: 'Carla Reyes' });
    expect((await get(`members/${String(wcVillage.memberId)}`, cookie)).status).toBe(404);
    expect((await post(`members/${String(requestId)}/remove`, liza)).status).toBe(404);

    // Removed: every session ends at once, and signing in again is refused.
    expect((await post(`members/${String(requestId)}/remove`, maria)).status).toBe(204);
    for (const old of [cookie, waiting.cookie]) {
      expect((await get('members/own', old)).status).toBe(401);
    }
    expect((await signIn()).status).toBe(403);

    expect(await everythingIn(wcVillage.hoaId)).toEqual(before);
  });

  it('answers every attempt on a row of the other HOA as if the row does not exist', async () => {
    const before = await everythingIn(wcVillage.hoaId);
    const guard = await signedIn('rico.santos@hoa-hub.test');
    const juan = await signedIn('juan.cruz@hoa-hub.test');
    const people = [wcVillage.memberId, wcVillage.adminId, wcVillage.guardId, wcVillage.pendingId];
    type Attempt = (id: number) => Promise<Answer>;
    const onPeople: Attempt[] = [
      (id) => get(`members/${String(id)}`, maria),
      (id) => get(`members/${String(id)}`, guard),
      (id) => get(`members/${String(id)}`, juan),
      (id) => patch(`members/${String(id)}`, { residency: 'tenant' }),
      (id) => post(`members/${String(id)}/remove`, maria),
      (id) => post(`members/${String(id)}/erase`, maria),
      (id) => post(`member-requests/${String(id)}/approve`, maria),
      (id) => post(`member-requests/${String(id)}/reject`, maria),
    ];
    const onLots: Attempt[] = [
      (id) => patch(`lots/${String(id)}`, { name: 'Lot 99' }),
      (id) => testApp.send('DELETE', `lots/${String(id)}`, { cookie: maria }),
    ];
    const attempts = [
      ...people.flatMap((id) => onPeople.map((attempt) => ({ attempt, id }))),
      ...onLots.map((attempt) => ({ attempt, id: wcVillage.lotId })),
    ];

    for (const { attempt, id } of attempts) {
      const theirs = await attempt(id);
      expect(theirs.status).toBe(404);
      // The same words, so the answer does not give away that the row exists.
      expect(theirs.body).toEqual((await attempt(NOT_AN_ID)).body);
    }

    expect(await everythingIn(wcVillage.hoaId)).toEqual(before);
  });

  it('keeps the other HOA out of every list an admin can open', async () => {
    // Something for every list of the other HOA to leak.
    const liza = await signedIn('liza.tan@hoa-hub.test');
    await post('invites', liza, { email: 'tess.garcia.jr@hoa-hub.test', role: 'security' });
    await post(`members/${String(wcVillage.memberId)}/remove`, liza);
    await post('invites', maria, { email: 'new.guard@hoa-hub.test', role: 'security' });

    const lists = [
      'members?group=residents',
      'members?group=guards_and_admins',
      'members?group=removed',
      'member-requests',
      'invites',
      'lots',
      'audit-trail',
      'join-link',
    ];
    for (const path of lists) {
      const [ours, theirs] = [await get(path, maria), await get(path, liza)];
      expect({ path, status: [ours.status, theirs.status] }).toEqual({ path, status: [200, 200] });
      expect({ path, body: ours.body }).not.toEqual({ path, body: theirs.body });
      // Naming the other HOA does not open its list.
      const joint = path.includes('?') ? '&' : '?';
      const asked = await get(`${path}${joint}hoaId=${String(wcVillage.hoaId)}`, maria);
      for (const { body } of [ours, asked]) {
        expect(`${path} ${JSON.stringify(body)}`).not.toMatch(WC_VILLAGE_DATA);
      }
    }
  });

  it('keeps an HOA Admin out of the Product Owner pages, for the other HOA and for their own', async () => {
    const before = await everythingIn(wcVillage.hoaId);
    const member = String(wcVillage.memberId);

    for (const { hoaId } of [wcVillage, greenfield]) {
      const hoa = `hoas/${String(hoaId)}`;
      const answers = [
        await get('hoas', maria),
        await get(hoa, maria),
        await get(`${hoa}/members`, maria),
        await get(`${hoa}/members/${member}`, maria),
        await post(`${hoa}/members/${member}/erase`, maria),
        await post(`${hoa}/admin-invites`, maria, { email: 'maria.two@hoa-hub.test' }),
      ];
      expect(answers.map(({ status }) => status)).toEqual([403, 403, 403, 403, 403, 403]);
    }

    expect(await everythingIn(wcVillage.hoaId)).toEqual(before);
  });
});
