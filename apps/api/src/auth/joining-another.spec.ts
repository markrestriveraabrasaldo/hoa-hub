import { eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createAccount, signInCookie, TEST_PASSWORD } from '../../test/accounts.js';
import type { Person } from '../../test/announcements.js';
import { googleSays, whenGoogleIsAsked } from '../../test/google.js';
import { alsoIn, createHoa, requestedBy, signedInAs, type TestHoa } from '../../test/hoas.js';
import { type Answer, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import {
  accounts,
  auditEntries,
  estates,
  invites,
  memberships,
  trustedBrowsers,
} from './auth.schema.js';
import { SIGN_UPS_PER_HOUR } from './join-request.js';

const testDatabase = openTestDatabase();
const NEW_PERSON = 'pedro.cruz@hoa-hub.test';
const DAY = 24 * 60 * 60 * 1000;

const refused = (code: string, status = 409) => ({ status, body: { code } });
const placesSchema = z.object({
  places: z.array(z.object({ hoaName: z.string(), role: z.string(), status: z.string() })),
});
const requestList = z.object({
  items: z.array(z.object({ id: z.number(), name: z.string(), removedBefore: z.boolean() })),
});

const lotOf = ({ lotIds: [first = 0] }: TestHoa) => first;
const rowsOf = ({ accountId }: Person) =>
  testDatabase.across((tx) =>
    tx
      .select()
      .from(memberships)
      .where(eq(memberships.accountId, accountId))
      .orderBy(memberships.id),
  );
const placeIn = async (person: Person, { hoaId }: TestHoa) =>
  (await rowsOf(person)).findLast((row) => row.hoaId === hoaId)?.id ?? 0;

/** Joining a second HOA with the account that is there, as a resident and as an admin (second-hoa spec). */
describe('joining another HOA', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let riverside: TestHoa;
  let maria: Person;
  let liza: Person;
  let juan: Person;
  let rico: Person;
  let sam: Person;
  let rosa: Person;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    testApp.emails.sent.length = 0;
    testApp.emails.comeBack();
    testApp.logged.length = 0;
    greenfield = await createHoa(testDatabase, 'Greenfield Village', ['Lot 14']);
    riverside = await createHoa(testDatabase, 'Riverside Homes', ['Lot 3']);
    const { hoaId } = greenfield;
    maria = await as({ name: 'Maria Lim', role: 'hoa_admin', hoaId });
    liza = await as({ name: 'Liza Tan', role: 'hoa_admin', hoaId: riverside.hoaId });
    juan = await as({ name: 'Juan Cruz', role: 'hoa_member', hoaId, lotId: lotOf(greenfield) });
    rico = await as({ name: 'Rico Santos', role: 'security', hoaId });
    const estateId = await testDatabase.across(async (tx) => {
      const [estate] = await tx.insert(estates).values({ name: 'Greenwoods Estate' }).returning();
      return estate?.id ?? 0;
    });
    rosa = await as({ name: 'Rosa Diaz', role: 'estate_admin', estateId });
    const owner = await createAccount(testApp.auth, testDatabase.db, 'Sam Navarro', {
      productOwner: true,
    });
    sam = { ...owner, cookie: await signInCookie(testApp.auth, owner.email) };
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  const as = (person: Parameters<typeof signedInAs>[2]): Promise<Person> =>
    signedInAs(testDatabase, testApp.auth, person);
  const get = (path: string, { cookie }: Person) => testApp.send('GET', path, { cookie });
  const post = (path: string, { cookie }: Person, body?: object, pageHoa?: number) =>
    testApp.send('POST', path, {
      cookie,
      ...(body === undefined ? {} : { body }),
      ...(pageHoa === undefined ? {} : { pageHoa }),
    });
  const ask = (person: Person, hoa = riverside, lotId = lotOf(hoa)) =>
    post(`join/${hoa.joinCode}/request`, person, { lotId, residency: 'owner' });
  const signUp = (email: string, hoa = riverside) =>
    testApp.send('POST', `join/${hoa.joinCode}/sign-up`, {
      body: {
        name: 'Somebody Else',
        email,
        password: 'a-made-up-password',
        lotId: lotOf(hoa),
        residency: 'tenant',
      },
    });
  const placesOf = async (person: Person) =>
    placesSchema.parse((await get('auth/me', person)).body).places;
  const requestsIn = async (admin: Person) =>
    requestList.parse((await get('member-requests', admin)).body).items;
  const decide = async (admin: Person, decision: 'approve' | 'reject') => {
    const [first] = await requestsIn(admin);
    return post(`member-requests/${String(first?.id)}/${decision}`, admin);
  };
  const remove = async (admin: Person, person: Person, hoa: TestHoa) =>
    post(`members/${String(await placeIn(person, hoa))}/remove`, admin);
  const open = ({ cookie }: Person, { hoaId }: TestHoa) =>
    testApp.send('PUT', 'auth/open-hoa', { cookie, body: { hoaId } });

  const invite = (admin: Person, email: string, role = 'hoa_admin') =>
    post('invites', admin, { email, role });
  const tokenSentTo = (email: string) =>
    /\/invite#token=([\w-]+)/.exec(testApp.emails.sentTo(email).at(-1)?.text ?? '')?.[1] ?? '';
  const lookUp = (email: string) =>
    testApp.send('POST', 'invites/look-up', { body: { token: tokenSentTo(email) } });
  const accept = (person: Person, email = person.email) =>
    post('invites/accept-signed-in', person, { token: tokenSentTo(email) });
  const acceptWithPassword = (email: string) =>
    testApp.send('POST', 'invites/accept', {
      body: { token: tokenSentTo(email), name: 'Somebody Else', password: 'a-made-up-password' },
    });

  describe('as a resident', () => {
    it('Asking', async () => {
      const answer = await ask(juan);

      expect(answer).toMatchObject({ status: 204 });
      expect(await requestsIn(liza)).toMatchObject([{ name: 'Juan Cruz', removedBefore: false }]);
      expect(await placesOf(juan)).toMatchObject([
        { hoaName: 'Greenfield Village', status: 'active' },
        { hoaName: 'Riverside Homes', status: 'waiting' },
      ]);
      // Nothing about the account changed, and no email asks them to prove anything.
      expect((await signInCookie(testApp.auth, juan.email)).length).toBeGreaterThan(0);
      expect(testApp.emails.sentTo(juan.email)).toEqual([]);
    });

    it('takes nothing but the lot and owner or tenant', async () => {
      const body = { lotId: lotOf(riverside), residency: 'owner' };
      const path = `join/${riverside.joinCode}/request`;

      for (const more of [{ role: 'hoa_admin' }, { status: 'active' }, { accountId: 1 }]) {
        expect((await post(path, juan, { ...body, ...more })).status).toBe(400);
      }
      expect((await testApp.send('POST', path, { body })).status).toBe(401);
      await expect(rowsOf(juan)).resolves.toHaveLength(1);
    });

    it('Not signed in', async () => {
      const before = await rowsOf(juan);

      const known = await signUp(juan.email);
      const unknown = await signUp(NEW_PERSON);

      expect(known).toEqual(unknown);
      await expect(rowsOf(juan)).resolves.toEqual(before);
      const [told, ...more] = testApp.emails.sentTo(juan.email);
      expect(more).toEqual([]);
      expect(told?.text).toContain('sign in first: http://localhost:5173/sign-in');
      expect(told?.text).toContain('open the join link of the HOA again');
      expect(told?.text).not.toMatch(/Greenfield|Riverside/);
    });

    it('Many sign-ups with the same email: one email a minute at most, and the same answer every time', async () => {
      const answers = [await signUp(juan.email), await signUp(juan.email)];

      expect(answers[1]).toEqual(answers[0]);
      expect(testApp.emails.sentTo(juan.email)).toHaveLength(1);
    });

    it('Signing up again with the same email', async () => {
      const started = await testApp.send('POST', `join/${riverside.joinCode}/google`, {
        body: { lotId: lotOf(riverside), residency: 'owner' },
      });
      const { url } = z.object({ url: z.url() }).parse(started.body);
      whenGoogleIsAsked(googleSays({ email: juan.email }));
      const query = new URLSearchParams({
        code: 'made-up-code',
        state: new URL(url).searchParams.get('state') ?? '',
      });

      const answer = await testApp.send('GET', `auth/callback/google?${query.toString()}`, {
        origin: null,
        cookie: started.cookie,
      });

      // The page itself says to sign in first, because Google has just proved the email.
      expect(answer.location).toBe(
        `http://localhost:5173/join/${riverside.joinCode}?google=has_account`,
      );
      await expect(rowsOf(juan)).resolves.toHaveLength(1);
      await expect(testDatabase.db.$count(accounts, eq(accounts.email, juan.email))).resolves.toBe(
        1,
      );
    });

    it('Already there', async () => {
      expect((await testApp.send('GET', `join/${greenfield.joinCode}`)).body).toMatchObject({
        hoaId: greenfield.hoaId,
      });

      expect(await ask(juan, greenfield)).toMatchObject(refused('already_in_hoa'));

      await expect(rowsOf(juan)).resolves.toHaveLength(1);
    });

    it('Sent twice', async () => {
      const answers = await Promise.all([ask(juan), ask(juan)]);

      expect(answers.map(({ status }) => status)).toEqual([204, 204]);
      expect(await requestsIn(liza)).toHaveLength(1);
    });

    it('Connection drops while asking', async () => {
      await ask(juan);

      // They got no answer, and send again.
      expect((await ask(juan)).status).toBe(204);

      expect(await requestsIn(liza)).toHaveLength(1);
    });

    it('Lot of another HOA or an old join link', async () => {
      expect((await ask(juan, riverside, lotOf(greenfield))).status).toBe(400);
      await post('join-link/replace', liza);
      expect(await ask(juan)).toMatchObject(refused('join_link_not_valid', 404));

      await expect(rowsOf(juan)).resolves.toHaveLength(1);
    });

    it('Approved', async () => {
      await ask(juan);
      testApp.emails.goDown();

      expect((await decide(liza, 'approve')).body).toMatchObject({ emailSent: false });

      expect(await placesOf(juan)).toMatchObject([{ status: 'active' }, { status: 'active' }]);
      expect((await open(juan, riverside)).status).toBe(204);
    });

    it('says in the email which HOA approved them, with a link that opens it', async () => {
      await ask(juan);
      await decide(liza, 'approve');

      const [email] = testApp.emails.sentTo(juan.email);
      expect(email?.subject).toBe('You are approved for Riverside Homes');
      expect(email?.text).toContain(`localhost:5173/?hoa=${String(riverside.hoaId)}`);
    });

    it('Rejected', async () => {
      await ask(juan);

      await decide(liza, 'reject');

      expect(await placesOf(juan)).toMatchObject([{ hoaName: 'Greenfield Village' }]);
      expect((await get('bills/own', juan)).status).toBe(200);
      // They may ask again.
      expect((await ask(juan)).status).toBe(204);
    });

    it('Request runs out', async () => {
      await ask(juan);

      await testDatabase.across((tx) =>
        tx
          .update(memberships)
          .set({ createdAt: new Date(Date.now() - 31 * DAY) })
          .where(eq(memberships.status, 'pending')),
      );
      await testApp.hourlyJobs.get('join-request-deadlines')?.();

      expect(await placesOf(juan)).toMatchObject([{ hoaName: 'Greenfield Village' }]);
      expect((await get('bills/own', juan)).status).toBe(200);
      expect((await ask(juan)).status).toBe(204);
    });

    it('Too many requests', async () => {
      for (let tries = 0; tries < SIGN_UPS_PER_HOUR; tries += 1) {
        // An old link of the HOA they are in counts too.
        await ask(juan);
      }

      expect((await ask(juan)).status).toBe(429);
      expect((await signUp(NEW_PERSON)).status).toBe(429);
    });

    it('No active place yet', async () => {
      const waiting = await requestedBy(testDatabase, testApp.auth, {
        name: 'Tess Garcia',
        hoaId: greenfield.hoaId,
        lotId: lotOf(greenfield),
      });
      const tess = { ...waiting, cookie: await signInCookie(testApp.auth, waiting.email) };

      expect(await ask(tess)).toMatchObject(refused('no_active_place'));

      await expect(rowsOf(tess)).resolves.toHaveLength(1);
    });

    it('Sixth HOA', async () => {
      for (const name of ['Aspen Homes', 'Maple Grove', 'Cedar Park']) {
        const hoa = await createHoa(testDatabase, name, ['Lot 1']);
        await alsoIn(testDatabase, juan.accountId, {
          hoaId: hoa.hoaId,
          role: 'hoa_member',
          lotId: lotOf(hoa),
        });
      }
      const sixth = await createHoa(testDatabase, 'Birch Lane', ['Lot 1']);
      // The fifth only waits, and counts.
      expect((await ask(juan)).status).toBe(204);

      expect(await ask(juan, sixth)).toMatchObject(refused('too_many_hoas'));

      await expect(rowsOf(juan)).resolves.toHaveLength(5);
    });

    it('never gets past 5 with two requests at the same moment', async () => {
      for (const name of ['Aspen Homes', 'Maple Grove', 'Cedar Park']) {
        const hoa = await createHoa(testDatabase, name, ['Lot 1']);
        await alsoIn(testDatabase, juan.accountId, {
          hoaId: hoa.hoaId,
          role: 'hoa_member',
          lotId: lotOf(hoa),
        });
      }
      const other = await createHoa(testDatabase, 'Birch Lane', ['Lot 1']);

      const answers = await Promise.all([ask(juan), ask(juan, other)]);

      expect(new Set(answers.map(({ status }) => status))).toEqual(new Set([204, 409]));
    });

    it('Joining a third HOA', async () => {
      await ask(juan);
      await decide(liza, 'approve');
      const aspen = await createHoa(testDatabase, 'Aspen Homes', ['Lot 1']);
      await open(juan, riverside);

      // From a tab that still shows the first one.
      const body = { lotId: lotOf(aspen), residency: 'owner' };
      const answer = await post(`join/${aspen.joinCode}/request`, juan, body, greenfield.hoaId);

      expect(answer.status).toBe(204);
      expect(await placesOf(juan)).toMatchObject([
        { hoaName: 'Greenfield Village', status: 'active' },
        { hoaName: 'Riverside Homes', status: 'active' },
        { hoaName: 'Aspen Homes', status: 'waiting' },
      ]);
    });

    it('Guard asks to join', async () => {
      for (const person of [rico, rosa]) {
        const before = await rowsOf(person);

        expect(await ask(person)).toMatchObject(refused('one_place_only'));

        await expect(rowsOf(person)).resolves.toEqual(before);
      }
    });

    it('Product Owner and a place in an HOA', async () => {
      expect(await ask(sam)).toMatchObject(refused('one_place_only'));
      await invite(maria, sam.email);
      expect(await accept(sam)).toMatchObject(refused('one_place_only'));

      await expect(rowsOf(sam)).resolves.toEqual([]);
      expect((await get('hoas', sam)).status).toBe(200);
    });
  });

  describe('coming back', () => {
    beforeEach(async () => {
      await ask(juan);
      await decide(liza, 'approve');
      await remove(maria, juan, greenfield);
    });

    it('Removed resident with another HOA comes back', async () => {
      expect((await ask(juan, greenfield)).status).toBe(204);

      expect(await requestsIn(maria)).toMatchObject([{ name: 'Juan Cruz', removedBefore: true }]);
      expect(await requestsIn(liza)).toEqual([]);
      expect(await open(juan, greenfield)).toMatchObject({ status: 404 });
      // The password they had still works.
      expect((await signInCookie(testApp.auth, juan.email)).length).toBeGreaterThan(0);

      await decide(maria, 'approve');
      expect((await open(juan, greenfield)).status).toBe(204);
    });

    it('Removed admin with another HOA comes back', async () => {
      const before = (await rowsOf(juan)).find(({ hoaId }) => hoaId === riverside.hoaId);
      await invite(maria, juan.email);
      expect((await lookUp(juan.email)).body).toMatchObject({ accept: 'sign_in' });

      expect((await accept(juan)).status).toBe(204);

      expect(await placesOf(juan)).toMatchObject([
        { hoaName: 'Riverside Homes', role: 'hoa_member' },
        { hoaName: 'Greenfield Village', role: 'hoa_admin' },
      ]);
      const after = (await rowsOf(juan)).find(({ hoaId }) => hoaId === riverside.hoaId);
      expect(after).toEqual(before);
    });

    it('Erased in this HOA and back again', async () => {
      const first = String(await placeIn(juan, greenfield));
      await post(`members/${first}/erase`, maria);
      await ask(juan, greenfield);
      expect(await requestsIn(maria)).toMatchObject([{ name: 'Juan Cruz' }]);
      await decide(maria, 'approve');

      const now = String(await placeIn(juan, greenfield));
      expect((await get(`members/${now}`, maria)).body).toMatchObject({
        name: 'Juan Cruz',
        email: juan.email,
      });
      expect((await get(`members/${first}`, maria)).body).toMatchObject({
        name: 'Former resident',
        email: null,
      });
    });

    it('Removed person tries another HOA', async () => {
      await remove(liza, juan, riverside);
      const aspen = await createHoa(testDatabase, 'Aspen Homes', ['Lot 1']);
      const before = await rowsOf(juan);

      expect((await signUp(juan.email, aspen)).status).toBe(204);

      await expect(rowsOf(juan)).resolves.toEqual(before);
    });

    it('lets someone with no other HOA sign up again in either of the two that removed them', async () => {
      await remove(liza, juan, riverside);

      expect((await signUp(juan.email, greenfield)).status).toBe(204);

      const last = (await rowsOf(juan)).at(-1);
      expect(last).toMatchObject({ hoaId: greenfield.hoaId, status: 'pending' });
    });
  });

  describe('as an admin', () => {
    it('Resident in one and admin in another', async () => {
      await invite(liza, juan.email);
      await testDatabase.db.delete(trustedBrowsers);

      expect((await accept(juan)).status).toBe(204);

      const rows = await rowsOf(juan);
      expect(rows).toMatchObject([
        { hoaId: greenfield.hoaId, role: 'hoa_member', status: 'active' },
        { hoaId: riverside.hoaId, role: 'hoa_admin', status: 'active' },
      ]);
      expect((await signInCookie(testApp.auth, juan.email)).length).toBeGreaterThan(0);
    });

    it('Invite to an existing account', async () => {
      await invite(liza, juan.email);
      expect((await lookUp(juan.email)).body).toMatchObject({
        organisation: 'Riverside Homes',
        accept: 'sign_in',
      });
      // Nobody gets a new password for an account that has one.
      expect(await acceptWithPassword(juan.email)).toMatchObject(refused('sign_in_to_accept'));
      await testDatabase.across((tx) => tx.execute(sql`DELETE FROM sign_in_codes`));

      expect((await accept(juan)).status).toBe(204);

      // The new HOA is open, and the code comes before anything else.
      expect((await get('auth/me', juan)).body).toMatchObject({
        codeStep: 'set_up',
        membership: { hoaName: 'Riverside Homes', role: 'hoa_admin' },
      });
      expect((await get('members', juan)).status).toBe(403);
      const trail = await testDatabase.across((tx) =>
        tx.select().from(auditEntries).where(eq(auditEntries.action, 'invite_accepted')),
      );
      expect(trail).toMatchObject([{ hoaId: riverside.hoaId, actorAccountId: juan.accountId }]);
    });

    it('Another person opens the invite', async () => {
      await invite(liza, juan.email);

      expect(await accept(maria, juan.email)).toMatchObject(
        refused('invite_for_someone_else', 403),
      );

      await expect(rowsOf(maria)).resolves.toHaveLength(1);
      // The invite is still there for the right person.
      expect((await accept(juan)).status).toBe(204);
    });

    it('Inviting tells nothing', async () => {
      const answers: Answer[] = [];
      for (const email of [juan.email, rico.email, sam.email, NEW_PERSON]) {
        answers.push(await invite(liza, email));
      }
      answers.push(await invite(liza, rosa.email, 'security'));

      for (const answer of answers) {
        expect(answer).toEqual(answers[0]);
      }
      const { items } = z
        .object({ items: z.array(z.looseObject({ email: z.string() })) })
        .parse((await get('invites', liza)).body);
      expect(items.map(({ email }) => email).toSorted()).toEqual(
        [juan.email, rico.email, sam.email, NEW_PERSON, rosa.email].toSorted(),
      );
      expect(new Set(items.map((item) => Object.keys(item).join())).size).toBe(1);
      // All of them are emailed the same words.
      const texts = [juan.email, NEW_PERSON].map((email) =>
        testApp.emails.sentTo(email)[0]?.text.replace(/token=\S+/, 'token='),
      );
      expect(texts[0]).toBe(texts[1]);
    });

    it('Already in the same HOA', async () => {
      expect(await invite(maria, juan.email)).toMatchObject(refused('already_in_hoa'));
      expect(testApp.emails.sent).toEqual([]);
    });

    it('takes the place of a request that waits in the same HOA', async () => {
      await ask(juan);
      await invite(liza, juan.email);

      expect((await accept(juan)).status).toBe(204);

      expect(await requestsIn(liza)).toEqual([]);
      expect(await placesOf(juan)).toMatchObject([{}, { role: 'hoa_admin', status: 'active' }]);
      // It works once.
      expect(await accept(juan)).toMatchObject(refused('invite_not_valid', 400));
    });

    it('Account invited as a guard', async () => {
      await invite(liza, juan.email, 'security');
      expect((await lookUp(juan.email)).body).toMatchObject({ accept: 'needs_own_email' });

      expect(await accept(juan)).toMatchObject(refused('needs_own_email'));

      await expect(rowsOf(juan)).resolves.toHaveLength(1);
      const inList = (await get('invites', liza)).body;
      expect(inList).toMatchObject({ items: [{ email: juan.email, expired: false }] });
    });

    it('Guard or Estate Admin accepts an invite as HOA Admin', async () => {
      for (const person of [rico, rosa]) {
        const before = await rowsOf(person);
        await invite(liza, person.email);

        expect(await accept(person)).toMatchObject(refused('one_place_only'));

        await expect(rowsOf(person)).resolves.toEqual(before);
      }
    });

    it('says on the page that an email whose access ended elsewhere cannot be used', async () => {
      await remove(maria, rico, greenfield);
      await invite(liza, rico.email, 'security');

      expect((await lookUp(rico.email)).body).toMatchObject({ accept: 'not_possible' });
      expect(await acceptWithPassword(rico.email)).toMatchObject(refused('email_has_account'));
    });

    it('lets in someone whose address another person signed up with and never proved', async () => {
      await requestedBy(testDatabase, testApp.auth, {
        name: 'Pedro Cruz',
        hoaId: greenfield.hoaId,
        lotId: lotOf(greenfield),
        verified: false,
      });
      await invite(liza, NEW_PERSON);
      expect((await lookUp(NEW_PERSON)).body).toMatchObject({ accept: 'new_password' });

      expect((await acceptWithPassword(NEW_PERSON)).status).toBe(204);

      const stranger = await testApp.send('POST', 'auth/sign-in', {
        body: { email: NEW_PERSON, password: TEST_PASSWORD },
      });
      expect(stranger.status).toBe(401);
    });

    it('New account', async () => {
      await invite(liza, NEW_PERSON);
      expect((await acceptWithPassword(NEW_PERSON)).status).toBe(204);

      const rows = await testDatabase.across((tx) =>
        tx
          .select({ hoaId: memberships.hoaId, status: memberships.status })
          .from(memberships)
          .innerJoin(accounts, eq(accounts.id, memberships.accountId))
          .where(eq(accounts.email, NEW_PERSON)),
      );
      expect(rows).toEqual([{ hoaId: riverside.hoaId, status: 'active' }]);
      await expect(
        testDatabase.across((tx) => tx.$count(invites, eq(invites.email, NEW_PERSON))),
      ).resolves.toBe(1);
    });
  });
});
