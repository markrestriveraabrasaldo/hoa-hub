import { eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createAccount, TEST_PASSWORD, testEmail } from '../../test/accounts.js';
import { googleSays, whenGoogleIsAsked } from '../../test/google.js';
import { createHoa, signedInAs, type TestHoa } from '../../test/hoas.js';
import { type Answer, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import {
  accountCredentials,
  accounts,
  linkTokens,
  memberships,
  signUpAttempts,
} from './auth.schema.js';

const testDatabase = openTestDatabase();
const { db } = testDatabase;
const EMAIL = testEmail('Pedro Cruz');
const PAGE = 'http://localhost:5173';

function tokenIn(text: string | undefined): string {
  const token = /#token=(\S+)/.exec(text ?? '')?.[1];
  if (token === undefined) {
    throw new Error('The email holds no link.');
  }
  return token;
}

function requests() {
  return testDatabase.across((tx) => tx.select().from(memberships).orderBy(memberships.id));
}

/** As if everything so far happened this long ago. */
async function letTimePass(interval: string): Promise<void> {
  await db
    .update(linkTokens)
    .set({ createdAt: sql`${linkTokens.createdAt} - ${interval}::interval` });
  await db
    .update(signUpAttempts)
    .set({ createdAt: sql`${signUpAttempts.createdAt} - ${interval}::interval` });
}

async function setStatus(status: 'expired' | 'rejected' | 'removed'): Promise<void> {
  await testDatabase.across((tx) => tx.update(memberships).set({ status }));
}

describe('signing up through a join link', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let westwood: TestHoa;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    testApp.emails.sent.length = 0;
    testApp.emails.comeBack();
    testApp.logged.length = 0;
    greenfield = await createHoa(testDatabase, 'Greenfield Homes', ['Lot 12', 'Lot 14']);
    westwood = await createHoa(testDatabase, 'Westwood HOA', ['Lot 12']);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  function form(changes: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      name: 'Pedro Cruz',
      email: EMAIL,
      password: TEST_PASSWORD,
      lotId: greenfield.lotIds[0],
      residency: 'tenant',
      ...changes,
    };
  }

  function signUp(changes: Record<string, unknown> = {}, hoa = greenfield): Promise<Answer> {
    return testApp.send('POST', `join/${hoa.joinCode}/sign-up`, { body: form(changes) });
  }

  async function verifyNewestLink(): Promise<void> {
    const token = tokenIn(testApp.emails.sentTo(EMAIL).at(-1)?.text);
    const answer = await testApp.send('POST', 'auth/verify-email', { body: { token } });
    expect(answer.status).toBe(204);
  }

  function signIn(password = TEST_PASSWORD): Promise<Answer> {
    return testApp.send('POST', 'auth/sign-in', { body: { email: EMAIL, password } });
  }

  function startGoogle(changes: Record<string, unknown> = {}, hoa = greenfield): Promise<Answer> {
    return testApp.send('POST', `join/${hoa.joinCode}/google`, {
      body: { lotId: greenfield.lotIds[0], residency: 'owner', ...changes },
    });
  }

  async function signedInWith(role: 'hoa_admin' | 'security', hoa = greenfield): Promise<string> {
    const { cookie } = await signedInAs(testDatabase, testApp.auth, {
      name: `${role === 'security' ? 'Rico' : 'Maria'} Lim`,
      role,
      hoaId: hoa.hoaId,
    });
    return cookie;
  }

  /** To Google and back, as the person Google says they are. */
  async function goAndComeBack(
    person: Parameters<typeof googleSays>[0],
    answer?: Record<string, string>,
  ): Promise<Answer> {
    const { body, cookie } = await startGoogle({ phone: '+63 917 000 0000' });
    const { url } = z.object({ url: z.url() }).parse(body);
    whenGoogleIsAsked(googleSays(person));
    const query = new URLSearchParams({
      ...(answer ?? { code: 'made-up-code' }),
      state: new URL(url).searchParams.get('state') ?? '',
    });
    return testApp.send('GET', `auth/callback/google?${query.toString()}`, {
      origin: null,
      cookie,
    });
  }

  describe('with a password', () => {
    it('makes one unverified account with one pending request, and sends the link to verify it', async () => {
      const answer = await signUp({ phone: '0917 000-0000' });

      expect(answer).toMatchObject({ status: 204, body: undefined });
      const [account] = await db.select().from(accounts);
      expect(account).toMatchObject({
        name: 'Pedro Cruz',
        email: EMAIL,
        emailVerified: false,
        phone: '09170000000',
        isProductOwner: false,
      });
      expect(await requests()).toMatchObject([
        {
          accountId: account?.id,
          hoaId: greenfield.hoaId,
          role: 'hoa_member',
          status: 'pending',
          lotId: greenfield.lotIds[0],
          residency: 'tenant',
        },
      ]);

      await verifyNewestLink();
      expect((await signIn()).status).toBe(204);
    });

    it('stores no readable password and no network address, and logs neither with the email', async () => {
      await signUp();

      const [credential] = await db.select().from(accountCredentials);
      expect(credential?.passwordHash).toMatch(/^\$argon2id\$/);
      const [attempt] = await db.select().from(signUpAttempts);
      expect(attempt?.networkHash).toMatch(/^[0-9a-f]{64}$/);
      const log = testApp.logged.join('\n');
      expect(log).toContain('join_requested');
      expect(log).not.toContain(EMAIL);
      expect(log).not.toContain(TEST_PASSWORD);
    });

    it.each([
      ['an empty name', { name: ' ' }, 'name'],
      ['a name over 100 characters', { name: 'a'.repeat(101) }, 'name'],
      ['a badly formatted email', { email: 'pedro@' }, 'email'],
      ['a phone number with letters', { phone: '0917-CALL-ME' }, 'phone'],
      ['a phone number that is too short', { phone: '12345' }, 'phone'],
      ['a short password', { password: 'too-short' }, 'password'],
      ['a common password', { password: 'password123456' }, 'password'],
      ['no lot', { lotId: undefined }, 'lotId'],
      ['neither owner nor tenant', { residency: 'guest' }, 'residency'],
    ])('refuses %s and says so', async (_, changes, field) => {
      const answer = await signUp(changes);

      expect(answer).toMatchObject({
        status: 400,
        body: { code: 'invalid_input', fields: [{ field }] },
      });
      await expect(db.$count(accounts)).resolves.toBe(0);
    });

    it('says everything that is wrong at once', async () => {
      const answer = await signUp({ name: '', email: 'nope', phone: 'x' });

      expect(answer.body).toMatchObject({
        fields: [{ field: 'phone' }, { field: 'name' }, { field: 'email' }],
      });
    });

    it("refuses another HOA's lot", async () => {
      const answer = await signUp({ lotId: westwood.lotIds[0] });

      expect(answer).toMatchObject({ status: 400, body: { fields: [{ field: 'lotId' }] } });
      await expect(db.$count(accounts)).resolves.toBe(0);
      await expect(db.$count(signUpAttempts)).resolves.toBe(0);
    });

    it('refuses everyone while the HOA has no lots', async () => {
      const empty = await createHoa(testDatabase, 'New HOA');

      expect(await signUp({}, empty)).toMatchObject({
        status: 409,
        body: { code: 'hoa_has_no_lots' },
      });
      await expect(db.$count(accounts)).resolves.toBe(0);
    });

    it('ignores extra fields that ask for more than a member gets', async () => {
      const answer = await signUp({
        role: 'hoa_admin',
        isProductOwner: true,
        status: 'active',
        hoaId: westwood.hoaId,
        emailVerified: true,
      });

      expect(answer.status).toBe(204);
      expect(await requests()).toMatchObject([
        { hoaId: greenfield.hoaId, role: 'hoa_member', status: 'pending' },
      ]);
      const [account] = await db.select().from(accounts);
      expect(account).toMatchObject({ isProductOwner: false, emailVerified: false });
    });

    it.each([
      ['one after the other', async () => [await signUp(), await signUp()]],
      ['at the same moment', () => Promise.all([signUp(), signUp()])],
    ])('makes one account and one request when sent twice, %s', async (_, sendTwice) => {
      const answers = await sendTwice();

      expect(answers.map(({ status }) => status)).toEqual([204, 204]);
      await expect(db.$count(accounts)).resolves.toBe(1);
      await expect(requests()).resolves.toHaveLength(1);
      expect(testApp.emails.sentTo(EMAIL)).toHaveLength(1);
      await verifyNewestLink();
    });

    it('says so when the email cannot be sent, and works when tried again', async () => {
      testApp.emails.goDown();
      expect(await signUp()).toMatchObject({ status: 503, body: { code: 'email_not_sent' } });
      const [account] = await db.select().from(accounts);
      expect(account?.emailVerified).toBe(false);

      testApp.emails.comeBack();
      expect((await signUp()).status).toBe(204);
      await expect(requests()).resolves.toHaveLength(1);
      await verifyNewestLink();
    });

    it.each(['no-such-code', 'a'.repeat(32)])('refuses the unknown link %s', async (joinCode) => {
      expect(await signUp({}, { ...greenfield, joinCode })).toMatchObject({
        status: 404,
        body: { code: 'join_link_not_valid' },
      });
      await expect(db.$count(accounts)).resolves.toBe(0);
    });

    it('refuses the 11th sign-up in an hour from one network address, for a while', async () => {
      const statuses: number[] = [];
      for (let count = 1; count <= 11; count += 1) {
        statuses.push((await signUp({ email: testEmail(`Person ${String(count)}`) })).status);
      }

      expect(statuses).toEqual([...Array.from({ length: 10 }, () => 204), 429]);
      await expect(db.$count(accounts)).resolves.toBe(10);

      await letTimePass('61 minutes');
      expect((await signUp({ email: testEmail('Person 11') })).status).toBe(204);
      // Nothing about a network address is kept longer than it is needed.
      await expect(db.$count(signUpAttempts)).resolves.toBe(1);
    });
  });

  describe('with an email that already has an account', () => {
    beforeEach(async () => {
      await signedInAs(testDatabase, testApp.auth, {
        name: 'Pedro Cruz',
        role: 'hoa_member',
        hoaId: westwood.hoaId,
        lotId: westwood.lotIds[0] ?? 0,
      });
    });

    it('makes no second account, and tells only the owner of the address, without naming the other HOA', async () => {
      const answer = await signUp();

      expect(answer).toMatchObject({ status: 204, body: undefined });
      await expect(db.$count(accounts)).resolves.toBe(1);
      expect(await requests()).toMatchObject([{ hoaId: westwood.hoaId, status: 'active' }]);
      const [email, ...others] = testApp.emails.sentTo(EMAIL);
      expect(others).toEqual([]);
      expect(email?.text).toContain('This email already has an account');
      expect(`${email?.subject ?? ''}${email?.text ?? ''}`).not.toContain('Westwood');
    });

    it('answers a stranger just as it answers someone new', async () => {
      const known = await signUp();
      const unknown = await signUp({ email: testEmail('Someone New') });
      expect(known).toEqual(unknown);

      testApp.emails.goDown();
      await letTimePass('2 minutes');
      const knownDown = await signUp();
      const unknownDown = await signUp({ email: testEmail('Someone Else') });
      expect(knownDown.status).toBe(503);
      expect(knownDown).toEqual(unknownDown);
    });

    it('sends that email at most once a minute', async () => {
      await signUp();
      await signUp();
      expect(testApp.emails.sentTo(EMAIL)).toHaveLength(1);

      await letTimePass('2 minutes');
      await signUp();
      expect(testApp.emails.sentTo(EMAIL)).toHaveLength(2);
    });

    it('changes nothing for someone another HOA removed', async () => {
      await setStatus('removed');

      expect((await signUp()).status).toBe(204);

      expect(await requests()).toMatchObject([{ hoaId: westwood.hoaId, status: 'removed' }]);
    });
  });

  describe('again', () => {
    it.each(['rejected', 'expired'] as const)(
      'is possible after a request was %s',
      async (status) => {
        await signUp();
        await verifyNewestLink();
        const { cookie } = await signIn();
        await setStatus(status);
        await letTimePass('2 minutes');

        await signUp({ lotId: greenfield.lotIds[1], password: 'another-made-up-one' });

        // The address must be proved again, and the old password and session are gone.
        expect((await testApp.send('GET', 'auth/me', { cookie })).status).toBe(401);
        expect((await signIn('another-made-up-one')).body).toMatchObject({
          code: 'email_not_verified',
        });
        await verifyNewestLink();
        expect((await signIn()).status).toBe(401);
        expect((await signIn('another-made-up-one')).status).toBe(204);
        expect(await requests()).toMatchObject([
          { status, lotId: greenfield.lotIds[0] },
          { status: 'pending', lotId: greenfield.lotIds[1] },
        ]);
        await expect(db.$count(accounts)).resolves.toBe(1);
      },
    );

    describe('after this HOA removed the person', () => {
      beforeEach(async () => {
        await signUp();
        await verifyNewestLink();
        await setStatus('removed');
        await letTimePass('2 minutes');
      });

      it('makes a new request for the same person, and keeps the old record and its name', async () => {
        expect((await signIn()).body).toMatchObject({ code: 'access_ended' });

        await signUp({ name: 'Somebody Else', password: 'another-made-up-one' });

        // Nobody has proved the address again yet, so no admin sees the request.
        const cookie = await signedInWith('hoa_admin');
        const waiting = () => testApp.send('GET', 'member-requests', { cookie });
        expect((await waiting()).body).toMatchObject({ total: 0 });
        await verifyNewestLink();
        expect((await waiting()).body).toMatchObject({
          items: [{ name: 'Pedro Cruz', email: EMAIL, removedBefore: true }],
        });

        expect((await signIn()).status).toBe(401);
        expect((await signIn('another-made-up-one')).status).toBe(204);
        const [removed, pending] = await requests();
        expect([removed?.status, pending?.status]).toEqual(['removed', 'pending']);
        expect(pending?.accountId).toBe(removed?.accountId);
      });

      it('changes none of their details on the word of someone who has not proved the email', async () => {
        const details = () =>
          db
            .select({ name: accounts.name, phone: accounts.phone })
            .from(accounts)
            .where(eq(accounts.email, EMAIL));
        await db.update(accounts).set({ phone: '09170000000' }).where(eq(accounts.email, EMAIL));

        await signUp({ name: 'A Stranger', phone: '0999 999 9999' });

        expect(await details()).toEqual([{ name: 'Pedro Cruz', phone: '09170000000' }]);
      });

      it('works with Google too, and keeps the name', async () => {
        await goAndComeBack({ email: EMAIL, name: 'Somebody Else' });

        const [account] = await db.select().from(accounts).where(eq(accounts.email, EMAIL));
        // Google has proved the email, so the new phone number is theirs.
        expect(account).toMatchObject({
          name: 'Pedro Cruz',
          phone: '+639170000000',
          emailVerified: true,
        });
        expect((await requests()).map(({ status }) => status)).toEqual(['removed', 'pending']);
      });

      it('is not possible in another HOA', async () => {
        await signUp({ lotId: westwood.lotIds[0] }, westwood);

        expect(await requests()).toMatchObject([{ hoaId: greenfield.hoaId, status: 'removed' }]);
        expect(testApp.emails.sentTo(EMAIL).at(-1)?.text).toContain('already has an account');
      });
    });

    it('keeps a removed person out even when an older request of theirs was rejected', async () => {
      await signUp();
      await verifyNewestLink();
      await setStatus('rejected');
      await letTimePass('2 minutes');
      await signUp();
      await verifyNewestLink();
      await testDatabase.across((tx) =>
        tx.update(memberships).set({ status: 'removed' }).where(eq(memberships.status, 'pending')),
      );

      expect((await signIn()).body).toMatchObject({ code: 'access_ended' });
    });

    it('lets the owner of an address take over from someone who used it first and never proved it', async () => {
      const theirs = { name: 'A Stranger', password: 'the-strangers-own' };
      expect((await signUp({ ...theirs, lotId: westwood.lotIds[0] }, westwood)).status).toBe(204);
      await letTimePass('2 minutes');

      await signUp();
      await verifyNewestLink();

      expect((await signIn('the-strangers-own')).status).toBe(401);
      expect((await signIn()).status).toBe(204);
      expect(await requests()).toMatchObject([{ hoaId: greenfield.hoaId, status: 'pending' }]);
    });

    it('never touches a Product Owner', async () => {
      const { accountId } = await createAccount(testApp.auth, db, 'Pedro Cruz', {
        productOwner: true,
        verified: false,
      });

      await signUp({ password: 'another-made-up-one' });

      await expect(requests()).resolves.toEqual([]);
      await expect(
        db.$count(accountCredentials, eq(accountCredentials.ownerAccountId, accountId)),
      ).resolves.toBe(1);
      expect(testApp.emails.sentTo(EMAIL)[0]?.text).toContain('already has an account');
    });
  });

  describe('with Google', () => {
    it('makes a verified account with a pending request, and signs in to the waiting page', async () => {
      const answer = await goAndComeBack({ email: 'Pedro.Cruz@hoa-hub.test', name: 'Pedro Cruz' });

      expect(answer).toMatchObject({ status: 302, location: `${PAGE}/` });
      const [account] = await db.select().from(accounts);
      expect(account).toMatchObject({
        name: 'Pedro Cruz',
        email: EMAIL,
        emailVerified: true,
        phone: '+639170000000',
        image: null,
      });
      expect(await requests()).toMatchObject([
        { hoaId: greenfield.hoaId, role: 'hoa_member', status: 'pending', residency: 'owner' },
      ]);
      expect(await testApp.send('GET', 'auth/me', { cookie: answer.cookie })).toMatchObject({
        body: { isProductOwner: false, membership: null },
      });
      expect(testApp.logged.join('\n')).not.toContain(EMAIL);
    });

    it('signs the same person in when they do it again', async () => {
      await goAndComeBack({ email: EMAIL });
      const again = await goAndComeBack({ email: EMAIL });

      expect(again.location).toBe(`${PAGE}/`);
      await expect(db.$count(accounts)).resolves.toBe(1);
      await expect(requests()).resolves.toHaveLength(1);
    });

    it('replaces a sign-up whose email nobody has proved', async () => {
      await signUp({ password: 'the-strangers-own' });

      expect((await goAndComeBack({ email: EMAIL })).location).toBe(`${PAGE}/`);

      expect((await signIn('the-strangers-own')).status).toBe(401);
      await expect(requests()).resolves.toHaveLength(1);
    });

    it.each(['rejected', 'expired'] as const)(
      'asks again after a request was %s',
      async (status) => {
        await goAndComeBack({ email: EMAIL });
        await setStatus(status);

        expect((await goAndComeBack({ email: EMAIL })).location).toBe(`${PAGE}/`);

        await expect(db.$count(accounts)).resolves.toBe(1);
        expect(await requests()).toMatchObject([{ status }, { status: 'pending' }]);
      },
    );

    it('makes no account for an email that has one in another HOA, and says so', async () => {
      await signedInAs(testDatabase, testApp.auth, {
        name: 'Pedro Cruz',
        role: 'security',
        hoaId: westwood.hoaId,
      });

      const answer = await goAndComeBack({ email: EMAIL });

      expect(answer.location).toBe(`${PAGE}/join/${greenfield.joinCode}?google=has_account`);
      await expect(db.$count(accounts)).resolves.toBe(1);
      await expect(requests()).resolves.toHaveLength(1);
    });

    it.each([
      [
        'Google has not verified the email',
        { email: EMAIL, verified: false },
        undefined,
        'google_email_not_verified',
      ],
      ['the person changes their mind', { email: EMAIL }, { error: 'access_denied' }, 'cancelled'],
    ])('makes nothing when %s, and goes back to the join page', async (_, person, said, word) => {
      const answer = await goAndComeBack(person, said);

      expect(answer.location).toBe(`${PAGE}/join/${greenfield.joinCode}?google=${word}`);
      await expect(db.$count(accounts)).resolves.toBe(0);
    });

    it('counts towards the limit for one network address', async () => {
      for (let count = 1; count <= 10; count += 1) {
        await signUp({ email: testEmail(`Person ${String(count)}`) });
      }

      const answer = await goAndComeBack({ email: EMAIL });

      expect(answer.location).toBe(`${PAGE}/join/${greenfield.joinCode}?google=too_many_sign_ups`);
      await expect(db.$count(accounts)).resolves.toBe(10);
    });

    it('checks the link and the lot before the trip to Google', async () => {
      expect((await startGoogle({}, { ...greenfield, joinCode: 'no-such-code' })).status).toBe(404);
      expect(await startGoogle({ lotId: westwood.lotIds[0] })).toMatchObject({
        status: 400,
        body: { fields: [{ field: 'lotId' }] },
      });
      expect((await startGoogle({ residency: undefined })).status).toBe(400);
    });
  });

  describe('replacing the link', () => {
    it('makes the old one stop working at once, and leaves the other HOA alone', async () => {
      const cookie = await signedInWith('hoa_admin');
      expect(await testApp.send('GET', 'join-link', { cookie })).toMatchObject({
        body: { joinLink: `${PAGE}/join/${greenfield.joinCode}` },
      });

      const replaced = await testApp.send('POST', 'join-link/replace', { cookie });

      const { joinLink } = z.object({ joinLink: z.string() }).parse(replaced.body);
      expect(joinLink).toMatch(/\/join\/[0-9a-f]{32}$/);
      const joinCode = joinLink.split('/').at(-1) ?? '';
      expect(joinCode).not.toBe(greenfield.joinCode);
      expect(await testApp.send('GET', 'join-link', { cookie })).toMatchObject({
        body: { joinLink },
      });
      expect((await testApp.send('GET', `join/${greenfield.joinCode}`)).status).toBe(404);
      expect((await signUp()).status).toBe(404);
      await expect(db.$count(accounts, eq(accounts.email, EMAIL))).resolves.toBe(0);
      expect((await signUp({}, { ...greenfield, joinCode })).status).toBe(204);
      expect((await testApp.send('GET', `join/${westwood.joinCode}`)).status).toBe(200);
    });

    it('is only for an HOA Admin', async () => {
      const cookie = await signedInWith('security');

      expect((await testApp.send('GET', 'join-link', { cookie })).status).toBe(403);
      expect((await testApp.send('POST', 'join-link/replace', { cookie })).status).toBe(403);
      expect((await testApp.send('GET', `join/${greenfield.joinCode}`)).status).toBe(200);
    });
  });
});
