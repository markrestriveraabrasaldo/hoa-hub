import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createAccount, signInCookie, TEST_PASSWORD } from '../../test/accounts.js';
import { idOf, type Person, postFields } from '../../test/announcements.js';
import { turnFeature } from '../../test/features.js';
import { formOf } from '../../test/forms.js';
import { alsoIn, createHoa, signedInAs, type TestHoa } from '../../test/hoas.js';
import { addApprovedPayment, addCharge } from '../../test/payments.js';
import { type Answer, type SendOptions, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { accounts, auditEntries, memberships, sessions, trustedBrowsers } from './auth.schema.js';

const testDatabase = openTestDatabase();
const OTHER_HOA_OPEN = { status: 409, body: { code: 'other_hoa_open' } };
const NOT_FOUND = { status: 404, body: { code: 'not_found' } };

const meSchema = z.object({
  membership: z.object({ hoaName: z.string(), role: z.string(), features: z.array(z.string()) }),
  codeStep: z.string().nullable(),
  places: z.array(
    z.object({
      hoaName: z.string(),
      role: z.string(),
      lotName: z.string().nullable(),
      status: z.string(),
      newThings: z.number().nullable(),
    }),
  ),
});
const listSchema = z.object({
  items: z.array(z.looseObject({ id: z.number(), name: z.string().optional() })),
  total: z.number(),
});

const firstLot = ({ lotIds: [first = 0] }: TestHoa) => first;
const placeOf = async ({ accountId }: Person, { hoaId }: TestHoa) => {
  const rows = await testDatabase.across((tx) =>
    tx.select().from(memberships).where(eq(memberships.accountId, accountId)),
  );
  return rows.findLast((row) => row.hoaId === hoaId);
};
const setPlace = (id: number, values: Partial<typeof memberships.$inferInsert>) =>
  testDatabase.across((tx) => tx.update(memberships).set(values).where(eq(memberships.id, id)));
const trailOf = ({ hoaId }: TestHoa) =>
  testDatabase.across((tx) =>
    tx
      .select({ action: auditEntries.action, targetId: auditEntries.targetId })
      .from(auditEntries)
      .where(eq(auditEntries.hoaId, hoaId)),
  );
/** Lets every browser of the person forget the code. */
const forgetBrowsers = () => testDatabase.db.delete(trustedBrowsers);
const ageSessions = (interval: string) =>
  testDatabase.db
    .update(sessions)
    .set({ updatedAt: sql`${sessions.updatedAt} - ${interval}::interval` });
/** What tells that there is another HOA. */
const expectNoOther = (shown: unknown, name: string) => {
  expect(JSON.stringify(shown)).not.toContain(name);
  expect(JSON.stringify(shown)).not.toMatch(/places|other_hoa|anotherHoa/i);
};

/** One account in two HOAs (second-hoa spec): which one is open, and what stays apart. */
describe('a person in two HOAs', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let riverside: TestHoa;
  let maria: Person;
  let liza: Person;
  let sam: Person;
  /** In both. Joined Greenfield Village first. */
  let juan: Person;
  let juanInGreenfield: number;
  let juanInRiverside: number;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    testApp.emails.sent.length = 0;
    testApp.logged.length = 0;
    greenfield = await createHoa(testDatabase, 'Greenfield Village', ['Lot 14', 'Lot 15']);
    riverside = await createHoa(testDatabase, 'Riverside Homes', ['Lot 3', 'Lot 4']);
    for (const { hoaId } of [greenfield, riverside]) {
      await turnFeature(testDatabase, hoaId, 'announcements', true);
    }
    maria = await as({ name: 'Maria Lim', role: 'hoa_admin', hoaId: greenfield.hoaId });
    liza = await as({ name: 'Liza Tan', role: 'hoa_admin', hoaId: riverside.hoaId });
    juan = await as({
      name: 'Juan Cruz',
      role: 'hoa_member',
      hoaId: greenfield.hoaId,
      lotId: firstLot(greenfield),
    });
    juanInGreenfield = (await placeOf(juan, greenfield))?.id ?? 0;
    juanInRiverside = await alsoIn(testDatabase, juan.accountId, {
      hoaId: riverside.hoaId,
      role: 'hoa_member',
      lotId: firstLot(riverside),
    });
    const owner = await createAccount(testApp.auth, testDatabase.db, 'Sam Navarro', {
      productOwner: true,
    });
    sam = { ...owner, cookie: await signInCookie(testApp.auth, owner.email) };
  });

  afterAll(async () => {
    await testApp.announcementEmailsTried();
    await testApp.close();
    await testDatabase.close();
  });

  const as = (person: Parameters<typeof signedInAs>[2]): Promise<Person> =>
    signedInAs(testDatabase, testApp.auth, person);
  const get = (path: string, { cookie }: Person, more: SendOptions = {}): Promise<Answer> =>
    testApp.send('GET', path, { cookie, ...more });
  const post = (path: string, { cookie }: Person, more: SendOptions = {}): Promise<Answer> =>
    testApp.send('POST', path, { cookie, ...more });
  /** Another device of the same person. */
  const onAnotherDevice = async (person: Person): Promise<Person> => ({
    ...person,
    cookie: await signInCookie(testApp.auth, person.email),
  });
  const open = ({ cookie }: Person, { hoaId }: { hoaId: number }) =>
    testApp.send('PUT', 'auth/open-hoa', { cookie, body: { hoaId } });
  const me = async (person: Person) => meSchema.parse((await get('auth/me', person)).body);
  const ofHoa = ({ hoaId }: TestHoa, id: number) =>
    get(`hoas/${String(hoaId)}/members/${String(id)}`, sam);
  const remove = (id: number, admin: Person) => post(`members/${String(id)}/remove`, admin);
  const erase = (id: number, admin: Person) => post(`members/${String(id)}/erase`, admin);
  const announce = async (admin: Person, title: string) =>
    idOf((await post('announcements', admin, { body: formOf(postFields({ title })) })).body);

  describe('changing between them', () => {
    it('Change', async () => {
      expect(await me(juan)).toMatchObject({
        membership: { hoaName: 'Greenfield Village' },
        places: [
          { hoaName: 'Greenfield Village', role: 'hoa_member', lotName: 'Lot 14' },
          { hoaName: 'Riverside Homes', role: 'hoa_member', lotName: 'Lot 3', status: 'active' },
        ],
      });

      expect((await open(juan, riverside)).status).toBe(204);

      expect((await me(juan)).membership.hoaName).toBe('Riverside Homes');
      expect((await get('bills/own', juan)).body).toMatchObject({ lot: { name: 'Lot 3' } });
      // Nobody's name is in the log, only ids.
      expect(testApp.logged.join('\n')).toContain('"event":"hoa_opened"');
      expect(testApp.logged.join('\n')).not.toMatch(/Juan|Riverside/);
    });

    it('Different features', async () => {
      await turnFeature(testDatabase, riverside.hoaId, 'dues', false);
      expect((await get('bills/own', juan)).status).toBe(200);

      await open(juan, riverside);
      expect((await me(juan)).membership.features).not.toContain('dues');
      expect(await get('bills/own', juan)).toMatchObject({
        status: 404,
        body: { code: 'feature_off' },
      });

      await open(juan, greenfield);
      expect((await me(juan)).membership.features).toContain('dues');
      expect((await get('bills/own', juan)).status).toBe(200);
    });

    it('One HOA only', async () => {
      expect((await me(maria)).places).toEqual([
        {
          hoaName: 'Greenfield Village',
          role: 'hoa_admin',
          lotName: null,
          status: 'active',
          newThings: null,
        },
      ]);
    });

    it('Next sign-in', async () => {
      await open(juan, riverside);

      const later = await onAnotherDevice(juan);

      expect((await me(later)).membership.hoaName).toBe('Riverside Homes');
    });

    it('keeps what is open on one device while another one changes', async () => {
      const phone = await onAnotherDevice(juan);
      await me(phone);
      await me(juan);

      await open(juan, riverside);

      expect((await me(juan)).membership.hoaName).toBe('Riverside Homes');
      expect((await me(phone)).membership.hoaName).toBe('Greenfield Village');
    });

    it('HOA they are not in', async () => {
      const aspen = await createHoa(testDatabase, 'Aspen Homes');

      const answers = [await open(juan, aspen), await open(juan, { hoaId: 999_999 })];

      expect(answers[0]).toMatchObject(NOT_FOUND);
      expect(answers[1]?.body).toEqual(answers[0]?.body);
      expect((await me(juan)).membership.hoaName).toBe('Greenfield Village');
    });

    it('HOA that waits for approval', async () => {
      await setPlace(juanInRiverside, { status: 'pending' });

      expect(await open(juan, riverside)).toMatchObject(NOT_FOUND);

      expect(await me(juan)).toMatchObject({
        membership: { hoaName: 'Greenfield Village' },
        places: [{ status: 'active' }, { hoaName: 'Riverside Homes', status: 'waiting' }],
      });
    });
  });

  describe('keeping them apart', () => {
    it('Data of the other HOA', async () => {
      const ids = await testDatabase.across(async (tx) => {
        const place = {
          hoaId: riverside.hoaId,
          lotId: firstLot(riverside),
          accountId: juan.accountId,
        };
        await addCharge(tx, place, { amount: 50_000, dueOn: '2026-12-15' });
        return { payment: await addApprovedPayment(tx, place, 50_000) };
      });
      const riversidePost = await announce(liza, 'Gate repair');
      const greenfieldPost = await announce(maria, 'Clean-up day');
      const own = [
        `payments/${String(ids.payment)}`,
        `lots/${String(firstLot(riverside))}/bills`,
        `lots/${String(firstLot(riverside))}/payments`,
        `announcements/${String(riversidePost)}`,
      ];
      const map = `hoas/${String(riverside.hoaId)}/map`;

      for (const path of own) {
        expect([path, (await get(path, juan)).status]).toEqual([path, 404]);
      }
      expect([403, 404]).toContain((await get(map, juan)).status);
      expect((await get('announcements', juan)).body).toMatchObject({
        total: 1,
        items: [{ id: greenfieldPost }],
      });

      await open(juan, riverside);
      for (const path of own) {
        expect([path, (await get(path, juan)).status]).toEqual([path, 200]);
      }
      expect((await get(`announcements/${String(greenfieldPost)}`, juan)).status).toBe(404);
      expect((await get('announcements', juan)).body).toMatchObject({
        total: 1,
        items: [{ id: riversidePost }],
      });
    });

    it('Admin in one and resident in the other', async () => {
      await setPlace(juanInRiverside, { role: 'hoa_admin', lotId: null, residency: null });
      const ofAdmins = [
        'members',
        'member-requests',
        'invites',
        'audit-trail',
        'join-link',
        'payment-reviews',
        'lot-balances',
        'pass-approvals',
        'gates',
        'gate-log',
        'dues-settings',
        'waiting-counts',
      ];

      for (const path of ofAdmins) {
        expect([path, (await get(path, juan)).status]).toEqual([path, 403]);
      }

      await open(juan, riverside);
      for (const path of ofAdmins) {
        expect([path, (await get(path, juan)).status]).toEqual([path, 200]);
      }
      const shown = JSON.stringify((await get('members?group=guards_and_admins', juan)).body);
      expect(shown).toContain('Liza Tan');
      expect(shown).not.toContain('Maria Lim');
    });

    it('Two tabs', async () => {
      await setPlace(juanInRiverside, { role: 'hoa_admin', lotId: null, residency: null });
      await setPlace(juanInGreenfield, { role: 'hoa_admin', lotId: null, residency: null });
      await open(juan, riverside);
      const body = { email: 'pedro.cruz@hoa-hub.test', role: 'security' };

      const fromOldTab = await post('invites', juan, { body, pageHoa: greenfield.hoaId });

      expect(fromOldTab).toMatchObject(OTHER_HOA_OPEN);
      expect(await get('members', juan, { pageHoa: greenfield.hoaId })).toMatchObject(
        OTHER_HOA_OPEN,
      );
      expect(testApp.emails.sent).toEqual([]);
      expect((await get('invites', juan)).body).toMatchObject({ total: 0 });
      // The old tab asks again who is signed in, which always answers.
      expect((await get('auth/me', juan, { pageHoa: greenfield.hoaId })).status).toBe(200);

      expect((await post('invites', juan, { body, pageHoa: riverside.hoaId })).status).toBe(204);
    });

    it('Change without saying which HOA', async () => {
      await setPlace(juanInRiverside, { role: 'hoa_admin', lotId: null, residency: null });
      await open(juan, riverside);
      const body = { email: 'pedro.cruz@hoa-hub.test', role: 'security' };

      expect(await post('invites', juan, { body })).toMatchObject(OTHER_HOA_OPEN);

      expect(testApp.emails.sent).toEqual([]);
      // With one HOA it can only be about that one.
      expect((await post('invites', liza, { body })).status).toBe(204);
    });

    it('never takes the HOA from the header', async () => {
      const answer = await get('bills/own', juan, { pageHoa: riverside.hoaId });

      expect(answer).toMatchObject(OTHER_HOA_OPEN);
      expect((await me(juan)).membership.hoaName).toBe('Greenfield Village');
    });

    it('Signing out from an old tab', async () => {
      await open(juan, riverside);

      const answer = await post('auth/sign-out', juan, { pageHoa: greenfield.hoaId });

      expect(answer.status).toBe(204);
      expect((await get('auth/me', juan)).status).toBe(401);
    });
  });

  describe('the protection of admins', () => {
    it('Resident HOA was used last', async () => {
      await setPlace(juanInRiverside, { role: 'hoa_admin', lotId: null, residency: null });
      await open(juan, greenfield);
      await forgetBrowsers();

      const later = await onAnotherDevice(juan);

      expect((await get('auth/me', later)).body).toMatchObject({ codeStep: 'enter', places: [] });
      expect(await get('bills/own', later)).toMatchObject({
        status: 403,
        body: { code: 'sign_in_code_needed' },
      });
      // Changing is no way around it.
      expect((await open(later, riverside)).status).toBe(403);
    });

    it('shows an admin their sign-in code while the resident HOA is open', async () => {
      expect((await get('auth/sign-in-code', juan)).status).toBe(403);
      await setPlace(juanInRiverside, { role: 'hoa_admin', lotId: null, residency: null });

      expect((await get('auth/sign-in-code', juan)).status).toBe(200);
    });

    it('Idle while the resident HOA is open', async () => {
      await setPlace(juanInRiverside, { role: 'hoa_admin', lotId: null, residency: null });
      await open(juan, greenfield);

      await ageSessions('12 hours 1 minute');

      expect((await get('bills/own', juan)).status).toBe(401);
    });

    it('Resident in two HOAs', async () => {
      await ageSessions('10 days');
      await forgetBrowsers();

      expect(await me(juan)).toMatchObject({ codeStep: null });
      expect((await get('bills/own', juan)).status).toBe(200);
    });

    it('Not an admin any more', async () => {
      await setPlace(juanInRiverside, { role: 'hoa_admin', lotId: null, residency: null });
      await me(juan);
      await setPlace(juanInRiverside, { status: 'removed' });

      const later = await onAnotherDevice(juan);
      await ageSessions('13 hours');

      expect(await me(later)).toMatchObject({ codeStep: null });
    });

    it('Becomes an admin while signed in', async () => {
      const phone = await onAnotherDevice(juan);
      await forgetBrowsers();
      expect((await get('bills/own', phone)).status).toBe(200);

      await setPlace(juanInRiverside, { role: 'hoa_admin', lotId: null, residency: null });

      for (const device of [juan, phone]) {
        expect(await get('bills/own', device)).toMatchObject({
          body: { code: 'sign_in_code_needed' },
        });
      }
      await ageSessions('12 hours 1 minute');
      expect((await get('auth/me', phone)).status).toBe(401);
    });
  });

  describe('privacy', () => {
    it('Admin looks at a member', async () => {
      const path = `members/${String(juanInGreenfield)}`;
      const alone = await as({
        name: 'Ana Reyes',
        role: 'hoa_member',
        hoaId: greenfield.hoaId,
        lotId: firstLot(greenfield),
      });
      const aloneId = (await placeOf(alone, greenfield))?.id ?? 0;

      const ofJuan = await get(path, maria);
      const ofAna = await get(`members/${String(aloneId)}`, maria);

      expect(ofJuan.status).toBe(200);
      expect(Object.keys(z.looseObject({}).parse(ofJuan.body))).toEqual(
        Object.keys(z.looseObject({}).parse(ofAna.body)),
      );
      for (const shown of [ofJuan, await get('members', maria), await get('audit-trail', maria)]) {
        expectNoOther(shown.body, 'Riverside');
      }
      expect((await get(`members/${String(juanInRiverside)}`, maria)).status).toBe(404);
    });

    it('Numbers an admin sees', async () => {
      await as({
        name: 'Ana Reyes',
        role: 'hoa_member',
        hoaId: greenfield.hoaId,
        lotId: firstLot(greenfield),
      });
      const id = await announce(maria, 'Clean-up day');
      await get(`announcements/${String(id)}`, juan);

      const members = listSchema.parse((await get('members', maria)).body);
      const shown = await get(`announcements/${String(id)}`, maria);

      expect(members.items.filter(({ name }) => name === 'Juan Cruz')).toHaveLength(1);
      expect(members.total).toBe(2);
      expect(shown.body).toMatchObject({ admin: { seenBy: { seen: 2, readers: 3 } } });
    });

    it('Product Owner looks at both HOAs', async () => {
      expectNoOther((await ofHoa(greenfield, juanInGreenfield)).body, 'Riverside');
      expectNoOther((await ofHoa(riverside, juanInRiverside)).body, 'Greenfield');
      expect((await ofHoa(greenfield, juanInRiverside)).status).toBe(404);
    });

    it('Password changed', async () => {
      const body = { currentPassword: TEST_PASSWORD, newPassword: 'another-made-up-one' };

      expect((await post('auth/password/change', juan, { body })).status).toBe(204);

      const entry = { action: 'password_changed', targetId: juan.accountId };
      await expect(trailOf(greenfield)).resolves.toEqual([entry]);
      await expect(trailOf(riverside)).resolves.toEqual([entry]);
      expectNoOther((await get('audit-trail', maria)).body, 'Riverside');
      expectNoOther((await get('audit-trail', liza)).body, 'Greenfield');
    });

    it('Account locked', async () => {
      for (let tries = 0; tries < 5; tries += 1) {
        await testApp.send('POST', 'auth/sign-in', {
          body: { email: juan.email, password: 'wrong-password' },
        });
      }

      const entry = { action: 'account_locked_out', targetId: juan.accountId };
      await expect(trailOf(greenfield)).resolves.toEqual([entry]);
      await expect(trailOf(riverside)).resolves.toEqual([entry]);
      expectNoOther((await get('audit-trail', maria)).body, 'Riverside');
    });

    it('tells the HOA where they are a resident nothing about their sign-in code', async () => {
      await setPlace(juanInRiverside, { role: 'hoa_admin', lotId: null, residency: null });
      const body = { email: juan.email };

      expect((await post('auth/sign-in-code/turn-off', sam, { body })).status).toBe(204);

      const told = (await trailOf(riverside)).map(({ action }) => action);
      expect(told).toEqual(['sign_in_code_turned_off']);
      const actions = (await trailOf(greenfield)).map(({ action }) => action);
      expect(actions).toEqual([]);
    });

    it('Member asks for the places of someone else', async () => {
      for (const person of [maria, sam]) {
        for (const path of ['places', 'auth/places', `accounts/${String(juan.accountId)}/places`]) {
          expect((await get(path, person)).status).toBe(404);
        }
        const asked = `auth/me?accountId=${String(juan.accountId)}`;
        expect(JSON.stringify((await get(asked, person)).body)).not.toContain('Riverside');
      }
    });
  });

  describe('leaving one of them', () => {
    it('Removed from one', async () => {
      await open(juan, riverside);

      expect((await remove(juanInGreenfield, maria)).status).toBe(204);

      expect(await me(juan)).toMatchObject({
        membership: { hoaName: 'Riverside Homes' },
        places: [{ hoaName: 'Riverside Homes' }],
      });
      expect((await get('bills/own', juan)).status).toBe(200);
      expect(await open(juan, greenfield)).toMatchObject(NOT_FOUND);
      await expect(trailOf(riverside)).resolves.toEqual([]);
    });

    it('Same answer to the admin', async () => {
      const ana = await as({
        name: 'Ana Reyes',
        role: 'hoa_member',
        hoaId: greenfield.hoaId,
        lotId: firstLot(greenfield),
      });
      const anaId = (await placeOf(ana, greenfield))?.id ?? 0;

      const answers = [await remove(juanInGreenfield, maria), await remove(anaId, maria)];

      expect(answers[0]).toEqual(answers[1]);
      const removed = listSchema.parse((await get('members?group=removed', maria)).body);
      expect(removed.items).toHaveLength(2);
      const [one, other] = removed.items.map((item) => Object.keys(item));
      expect(one).toEqual(other);
      const entries = await testDatabase.across((tx) =>
        tx.select().from(auditEntries).where(eq(auditEntries.hoaId, greenfield.hoaId)),
      );
      expect(entries.map(({ action, details }) => ({ action, details }))).toEqual([
        { action: 'member_removed', details: { role: 'hoa_member' } },
        { action: 'member_removed', details: { role: 'hoa_member' } },
      ]);
    });

    it('Removed from the one that is open', async () => {
      await open(juan, greenfield);
      await remove(juanInGreenfield, maria);

      const pressed = await post('announcements/1/end', juan, { pageHoa: greenfield.hoaId });

      expect(pressed).toMatchObject(OTHER_HOA_OPEN);
      expect((await me(juan)).membership.hoaName).toBe('Riverside Homes');
    });

    it('Removed from the last one', async () => {
      await remove(juanInGreenfield, maria);
      await remove(juanInRiverside, liza);

      expect((await get('auth/me', juan)).status).toBe(401);
      const again = await testApp.send('POST', 'auth/sign-in', {
        body: { email: juan.email, password: TEST_PASSWORD },
      });
      expect(again.status).toBeGreaterThanOrEqual(400);
    });

    it('Last place removed while a request waits', async () => {
      await setPlace(juanInRiverside, { status: 'pending' });
      expect((await get('member-requests', liza)).body).toMatchObject({ total: 1 });

      await remove(juanInGreenfield, maria);

      expect((await get('member-requests', liza)).body).toMatchObject({ total: 0 });
      const late = await post(`member-requests/${String(juanInRiverside)}/approve`, liza);
      expect(late.status).toBe(404);
      await expect(placeOf(juan, riverside)).resolves.toBeUndefined();
    });

    it('ends up with no place when a removal and an approval come at the same moment', async () => {
      await setPlace(juanInRiverside, { status: 'pending' });

      await Promise.all([
        remove(juanInGreenfield, maria),
        post(`member-requests/${String(juanInRiverside)}/approve`, liza),
      ]);

      // Either the request was approved first and stays, or it ended with the last place.
      const left = await placeOf(juan, riverside);
      const signedIn = (await get('auth/me', juan)).status;
      expect([left?.status, signedIn]).toEqual(
        left === undefined ? [undefined, 401] : ['active', 200],
      );
    });

    it('Erased in one', async () => {
      await remove(juanInGreenfield, maria);

      expect((await erase(juanInGreenfield, maria)).status).toBe(204);

      const here = await get(`members/${String(juanInGreenfield)}`, maria);
      expect(here.body).toMatchObject({
        name: 'Former resident',
        email: null,
        phone: null,
        erased: true,
      });
      expect(JSON.stringify((await get('audit-trail', maria)).body)).not.toContain('Juan');
      const there = await get(`members/${String(juanInRiverside)}`, liza);
      expect(there.body).toMatchObject({ name: 'Juan Cruz', email: juan.email, erased: false });
      // Twice changes nothing and says the same.
      expect((await erase(juanInGreenfield, maria)).status).toBe(204);
      expect((await get('bills/own', juan)).status).toBe(200);
    });

    it('erases the account once the last HOA erased it', async () => {
      await remove(juanInGreenfield, maria);
      await erase(juanInGreenfield, maria);
      await remove(juanInRiverside, liza);

      expect((await erase(juanInRiverside, liza)).status).toBe(204);

      const [account] = await testDatabase.db
        .select()
        .from(accounts)
        .where(eq(accounts.id, juan.accountId));
      expect(account).toMatchObject({ name: 'Former resident', phone: null });
      expect(account?.email).toMatch(/@erased\.invalid$/);
    });
  });
});
