import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAccount } from '../../test/accounts.js';
import { createHoa, signedInAs, type TestHoa } from '../../test/hoas.js';
import { type Answer, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { accounts, auditEntries, invites, memberships } from './auth.schema.js';

const PASSWORD = 'a-made-up-password';
const INVITE_NOT_VALID = { status: 400, body: { code: 'invite_not_valid' } };
const GUARD = 'pedro.cruz@hoa-hub.test';

const testDatabase = openTestDatabase();
const { db } = testDatabase;

/** Moves the clock on by making every invite older. */
async function ageInvites(interval: string): Promise<void> {
  await testDatabase.across((tx) =>
    tx.update(invites).set({
      emailSentAt: sql`${invites.emailSentAt} - ${interval}::interval`,
      expiresAt: sql`${invites.expiresAt} - ${interval}::interval`,
    }),
  );
}

function membershipOf(email: string) {
  return testDatabase.across((tx) =>
    tx
      .select({
        hoaId: memberships.hoaId,
        role: memberships.role,
        status: memberships.status,
        emailVerified: accounts.emailVerified,
        isProductOwner: accounts.isProductOwner,
        name: accounts.name,
      })
      .from(memberships)
      .innerJoin(accounts, eq(accounts.id, memberships.accountId))
      .where(eq(accounts.email, email)),
  );
}

describe('invitations', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let admin: { accountId: number; email: string; cookie: string };

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    testApp.emails.sent.length = 0;
    testApp.emails.comeBack();
    testApp.logged.length = 0;
    greenfield = await createHoa(testDatabase, 'Greenfield Village', ['Lot 1']);
    admin = await signedInAs(testDatabase, testApp.auth, {
      name: 'Maria Lim',
      role: 'hoa_admin',
      hoaId: greenfield.hoaId,
    });
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  function invite(
    email = GUARD,
    role = 'security',
    cookie: string | undefined = admin.cookie,
  ): Promise<Answer> {
    return testApp.send('POST', 'invites', { body: { email, role }, cookie });
  }

  function accept(token: string, extra: object = {}): Promise<Answer> {
    return testApp.send('POST', 'invites/accept', {
      body: { token, name: 'Pedro Cruz', password: PASSWORD, ...extra },
    });
  }

  function listed(cookie = admin.cookie): Promise<Answer> {
    return testApp.send('GET', 'invites', { cookie });
  }

  /** The token in the link of the newest email sent to an address. */
  function tokenSentTo(email: string): string {
    const text = testApp.emails.sentTo(email).at(-1)?.text ?? '';
    const token = /http:\/\/localhost:5173\/invite#token=([\w-]+)/.exec(text)?.[1];
    if (token === undefined) {
      throw new Error('No invite was emailed to that address.');
    }
    return token;
  }

  describe('accepting', () => {
    it.each(['security', 'hoa_admin'])(
      'gives a person invited as %s an account in that HOA with that role',
      async (role) => {
        expect((await invite(GUARD, role)).status).toBe(204);
        await ageInvites('6 days 23 hours');

        expect((await accept(tokenSentTo(GUARD))).status).toBe(204);

        await expect(membershipOf(GUARD)).resolves.toEqual([
          {
            hoaId: greenfield.hoaId,
            role,
            status: 'active',
            emailVerified: true,
            isProductOwner: false,
            name: 'Pedro Cruz',
          },
        ]);
        const signedIn = await testApp.send('POST', 'auth/sign-in', {
          body: { email: GUARD, password: PASSWORD },
        });
        expect(signedIn.status).toBe(204);
        const me = await testApp.send('GET', 'auth/me', { cookie: signedIn.cookie });
        expect(me.body).toEqual({
          isProductOwner: false,
          membership: {
            hoaId: greenfield.hoaId,
            hoaName: 'Greenfield Village',
            role,
            features: ['dues', 'gate_passes', 'map'],
          },
          estate: null,
          // An admin sets up a sign-in code before anything else opens.
          codeStep: role === 'hoa_admin' ? 'set_up' : null,
          // The list of HOAs waits for the code too.
          places:
            role === 'hoa_admin'
              ? []
              : [
                  {
                    hoaId: greenfield.hoaId,
                    hoaName: 'Greenfield Village',
                    role,
                    lotName: null,
                    status: 'active',
                    newThings: null,
                  },
                ],
        });
      },
    );

    it('ignores extra fields that ask for another role, HOA or email', async () => {
      const other = await createHoa(testDatabase, 'WC Village 3');
      await invite();

      const answer = await accept(tokenSentTo(GUARD), {
        role: 'hoa_admin',
        isProductOwner: true,
        hoaId: other.hoaId,
        email: 'someone.else@hoa-hub.test',
      });

      expect(answer.status).toBe(204);
      await expect(membershipOf(GUARD)).resolves.toMatchObject([
        { hoaId: greenfield.hoaId, role: 'security', isProductOwner: false },
      ]);
      await expect(db.$count(accounts)).resolves.toBe(2);
    });

    it('works once, even when opened twice at the same moment', async () => {
      await invite();
      const token = tokenSentTo(GUARD);

      const answers = await Promise.all([accept(token), accept(token)]);

      expect(answers.map(({ status }) => status).toSorted((a, b) => a - b)).toEqual([204, 400]);
      expect(await accept(token)).toMatchObject(INVITE_NOT_VALID);
      await expect(membershipOf(GUARD)).resolves.toHaveLength(1);
    });

    it('refuses an invite after 7 days, until the admin sends a new one', async () => {
      await invite();
      const expired = tokenSentTo(GUARD);
      await ageInvites('7 days 1 minute');

      expect(await accept(expired)).toMatchObject(INVITE_NOT_VALID);
      await expect(membershipOf(GUARD)).resolves.toEqual([]);
      expect((await listed()).body).toMatchObject({ items: [{ email: GUARD, expired: true }] });

      expect((await invite()).status).toBe(204);
      expect((await accept(tokenSentTo(GUARD))).status).toBe(204);
    });

    it('refuses a made-up link and one replaced by a newer invite', async () => {
      await invite();
      const older = tokenSentTo(GUARD);
      await ageInvites('2 minutes');
      await invite();

      expect(await accept('made-up-token')).toMatchObject(INVITE_NOT_VALID);
      expect(await accept(older)).toMatchObject(INVITE_NOT_VALID);
    });

    it('makes no second account for an email that has one, and does not say where', async () => {
      const other = await createHoa(testDatabase, 'WC Village 3');
      const guard = await signedInAs(testDatabase, testApp.auth, {
        name: 'Pedro Cruz',
        role: 'security',
        hoaId: other.hoaId,
      });
      expect((await invite(guard.email)).status).toBe(204);

      const answer = await accept(tokenSentTo(guard.email));

      expect(answer).toMatchObject({ status: 409, body: { code: 'sign_in_to_accept' } });
      expect(JSON.stringify(answer.body)).not.toContain('WC Village');
      await expect(membershipOf(guard.email)).resolves.toMatchObject([{ hoaId: other.hoaId }]);
    });

    it('lets a person this HOA removed back in, with their old name and a new password', async () => {
      const guard = await signedInAs(testDatabase, testApp.auth, {
        name: 'Pedro Cruz',
        role: 'security',
        hoaId: greenfield.hoaId,
      });
      await testDatabase.across((tx) =>
        tx
          .update(memberships)
          .set({ status: 'removed' })
          .where(eq(memberships.accountId, guard.accountId)),
      );
      await invite(guard.email);

      const answer = await accept(tokenSentTo(guard.email), {
        name: 'Somebody Else',
        password: 'another-made-up-one',
      });

      expect(answer.status).toBe(204);
      const places = await membershipOf(guard.email);
      expect(places.map(({ status }) => status).toSorted()).toEqual(['active', 'removed']);
      expect(places[0]).toMatchObject({ name: 'Pedro Cruz' });
      const signIn = (password: string) =>
        testApp.send('POST', 'auth/sign-in', { body: { email: guard.email, password } });
      expect((await signIn('made-up-test-password')).status).toBe(401);
      expect((await signIn('another-made-up-one')).status).toBe(204);
    });

    it('checks the name and the password, and the link still works afterwards', async () => {
      await invite();
      const token = tokenSentTo(GUARD);

      const answer = await accept(token, { name: ' ', password: 'short' });

      expect(answer).toMatchObject({
        status: 400,
        body: {
          fields: [
            { field: 'name', message: 'Enter your full name.' },
            { field: 'password', message: 'Use at least 10 characters.' },
          ],
        },
      });
      expect((await accept(token)).status).toBe(204);
    });

    it('shows what the invite is for before it is accepted, and nothing after', async () => {
      await invite();
      const body = { token: tokenSentTo(GUARD) };

      expect(await testApp.send('POST', 'invites/look-up', { body })).toMatchObject({
        status: 200,
        body: { organisation: 'Greenfield Village', role: 'security', email: GUARD },
      });

      await accept(body.token);
      expect(await testApp.send('POST', 'invites/look-up', { body })).toMatchObject(
        INVITE_NOT_VALID,
      );
    });
  });

  describe('who may invite', () => {
    it.each([
      ['hoa_member', 'Ana Reyes'],
      ['security', 'Rico Santos'],
    ] as const)('refuses a person with the role %s', async (role, name) => {
      const person = await signedInAs(testDatabase, testApp.auth, {
        name,
        role,
        hoaId: greenfield.hoaId,
        ...(role === 'hoa_member' ? { lotId: greenfield.lotIds[0] ?? 0 } : {}),
      });

      expect((await invite(GUARD, 'security', person.cookie)).status).toBe(403);
      expect((await listed(person.cookie)).status).toBe(403);
      expect(testApp.emails.sent).toEqual([]);
    });

    it('refuses someone who is not signed in', async () => {
      const answer = await testApp.send('POST', 'invites', {
        body: { email: GUARD, role: 'security' },
      });

      expect(answer.status).toBe(401);
    });

    it('refuses a role that is not invited, and an HOA named in the request', async () => {
      expect((await invite(GUARD, 'hoa_member')).status).toBe(400);
      expect((await invite(GUARD, 'product_owner')).status).toBe(400);
      const named = await testApp.send('POST', 'invites', {
        body: { email: GUARD, role: 'security', hoaId: 99 },
        cookie: admin.cookie,
      });
      expect(named.status).toBe(400);
    });

    it("never shows an admin another HOA's invites", async () => {
      const other = await createHoa(testDatabase, 'WC Village 3');
      const otherAdmin = await signedInAs(testDatabase, testApp.auth, {
        name: 'Liza Tan',
        role: 'hoa_admin',
        hoaId: other.hoaId,
      });
      await invite();

      expect((await listed(otherAdmin.cookie)).body).toEqual({ items: [], total: 0 });
      expect((await listed()).body).toMatchObject({
        items: [{ email: GUARD, role: 'security', expired: false, emailSent: true }],
        total: 1,
      });
    });

    it('says so when the person is already in the HOA', async () => {
      expect(await invite(admin.email)).toMatchObject({
        status: 409,
        body: { code: 'already_in_hoa' },
      });
    });

    it('does not tell an admin that an email has an account elsewhere', async () => {
      const stranger = await createAccount(testApp.auth, db, 'Sam Navarro');

      expect(await invite(stranger.email)).toEqual(await invite(GUARD));
    });
  });

  describe('sending the email', () => {
    it('tells the admin when it fails, keeps the invite, and can send it again at once', async () => {
      testApp.emails.goDown();

      expect(await invite()).toMatchObject({ status: 503, body: { code: 'email_not_sent' } });
      expect((await listed()).body).toMatchObject({ items: [{ email: GUARD, emailSent: false }] });

      testApp.emails.comeBack();
      expect((await invite()).status).toBe(204);
      expect((await listed()).body).toMatchObject({ items: [{ emailSent: true }], total: 1 });
      expect((await accept(tokenSentTo(GUARD))).status).toBe(204);
    });

    it('sends at most one a minute to the same person', async () => {
      await invite();
      await ageInvites('58 seconds');
      expect(await invite()).toMatchObject({
        status: 429,
        body: { message: expect.stringMatching(/again in [12] seconds?\.$/) as unknown },
      });

      await ageInvites('3 seconds');
      expect((await invite()).status).toBe(204);
      expect(testApp.emails.sent).toHaveLength(2);
    });

    it('sends one email for a double click', async () => {
      const answers = await Promise.all([invite(), invite()]);

      expect(answers.map(({ status }) => status).toSorted((a, b) => a - b)).toEqual([204, 429]);
      expect(testApp.emails.sent).toHaveLength(1);
      expect((await listed()).body).toMatchObject({ total: 1 });
    });
  });

  it('records the invite and its acceptance, without the email address', async () => {
    await invite();
    await accept(tokenSentTo(GUARD));

    const trail = await testDatabase.across((tx) =>
      tx.select().from(auditEntries).orderBy(auditEntries.id),
    );

    expect(trail).toMatchObject([
      {
        hoaId: greenfield.hoaId,
        actorAccountId: admin.accountId,
        action: 'invite_sent',
        details: { role: 'security' },
      },
      { hoaId: greenfield.hoaId, action: 'invite_accepted', details: { role: 'security' } },
    ]);
    expect(JSON.stringify(trail)).not.toContain(GUARD);
  });

  it('stores only a hash of the token, and logs neither it nor the address', async () => {
    await invite();
    const token = tokenSentTo(GUARD);
    await accept(token);

    const rows = await testDatabase.across((tx) => tx.select().from(invites));
    expect(JSON.stringify(rows)).not.toContain(token);
    const log = testApp.logged.join('\n');
    expect(log).toContain('invite_accepted');
    expect(log).not.toContain(token);
    expect(log).not.toContain(GUARD);
  });
});
