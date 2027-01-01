import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createAccount, signInCookie, TEST_AUTH_SECRET } from '../../test/accounts.js';
import { createHoa, signedInAs } from '../../test/hoas.js';
import { type Answer, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { accounts, auditEntries, invites, sessions, signInCodes } from './auth.schema.js';
import { codeAt, CodeVault, newCodeSecret, stepAt } from './one-time-codes.js';

const PASSWORD = 'a-made-up-password';
const ANA = 'ana.reyes@hoa-hub.test';
const KEY = newCodeSecret();
const WRONG_CODE = { status: 400, body: { fields: [{ field: 'code' }] } };

const testDatabase = openTestDatabase();
const { db } = testDatabase;
const vault = new CodeVault(TEST_AUTH_SECRET);

const person = z.object({ id: z.number(), name: z.string(), addedByName: z.string().nullable() });
const listSchema = z.object({
  owners: z.array(person),
  invites: z.array(z.object({ id: z.number(), email: z.string(), emailSent: z.boolean() })),
});
const historySchema = z.object({
  items: z.array(
    z.object({
      action: z.string(),
      actorName: z.string().nullable(),
      personName: z.string().nullable(),
      invitedEmail: z.string().nullable(),
    }),
  ),
  total: z.number(),
});

interface Owner {
  readonly accountId: number;
  readonly email: string;
  readonly cookie: string;
}

/** What the authenticator app shows now. It counts as new each time, as after half a minute. */
async function newCode(): Promise<string> {
  await db.update(signInCodes).set({ lastStep: 0 });
  return codeAt(KEY, stepAt(new Date()));
}

/** Lets the same person be emailed again, as after a minute. */
const aMinuteLater = () =>
  testDatabase.across((tx) =>
    tx.update(invites).set({ emailSentAt: sql`${invites.emailSentAt} - interval '61 seconds'` }),
  );

/** The product-owners spec. */
describe('product owners', () => {
  let testApp: TestApp;
  let sam: Owner;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    testApp.emails.sent.length = 0;
    testApp.emails.comeBack();
    testApp.logged.length = 0;
    sam = await owner('Sam Navarro');
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  /** A Product Owner whose authenticator app has `KEY`. */
  async function owner(name: string): Promise<Owner> {
    const account = await createAccount(testApp.auth, db, name, { productOwner: true });
    await db
      .update(signInCodes)
      .set({ secret: vault.seal(KEY, account.accountId) })
      .where(eq(signInCodes.accountId, account.accountId));
    return { ...account, cookie: await signInCookie(testApp.auth, account.email) };
  }

  const invite = async (email = ANA, by = sam, code?: string): Promise<Answer> =>
    testApp.send('POST', 'product-owners/invites', {
      cookie: by.cookie,
      body: { email, code: code ?? (await newCode()) },
    });
  const remove = async (accountId: number, by = sam, code?: string): Promise<Answer> =>
    testApp.send('POST', `product-owners/${String(accountId)}/remove`, {
      cookie: by.cookie,
      body: { code: code ?? (await newCode()) },
    });
  const accept = (token: string, name = 'Ana Reyes', extra: object = {}): Promise<Answer> =>
    testApp.send('POST', 'invites/accept', { body: { token, name, password: PASSWORD, ...extra } });
  const list = async (by = sam) =>
    listSchema.parse((await testApp.send('GET', 'product-owners', { cookie: by.cookie })).body);
  const history = async () =>
    historySchema.parse(
      (await testApp.send('GET', 'product-owners/history', { cookie: sam.cookie })).body,
    );
  const names = async () => (await list()).owners.map(({ name }) => name);
  const signIn = (email: string) =>
    testApp.send('POST', 'auth/sign-in', { body: { email, password: PASSWORD } });

  function tokenSentTo(email: string): string {
    const text = testApp.emails.sentTo(email).at(-1)?.text ?? '';
    return /http:\/\/localhost:5173\/invite#token=([\w-]+)/.exec(text)?.[1] ?? 'no invite was sent';
  }

  async function addAna(): Promise<number> {
    await invite();
    expect((await accept(tokenSentTo(ANA))).status).toBe(204);
    const ana = (await list()).owners.find(({ name }) => name === 'Ana Reyes');
    return ana?.id ?? 0;
  }

  describe('inviting', () => {
    it('makes the invited person a Product Owner, who sets up a sign-in code first', async () => {
      expect((await invite()).status).toBe(204);
      expect((await list()).invites).toMatchObject([{ email: ANA, emailSent: true }]);
      const token = tokenSentTo(ANA);
      expect((await testApp.send('POST', 'invites/look-up', { body: { token } })).body).toEqual({
        organisation: 'HOA Hub',
        role: 'product_owner',
        email: ANA,
        accept: 'new_password',
      });

      expect((await accept(token)).status).toBe(204);

      expect(await list()).toMatchObject({
        owners: [
          { name: 'Sam Navarro', addedByName: null },
          { name: 'Ana Reyes', addedByName: 'Sam Navarro' },
        ],
        invites: [],
      });
      const { cookie } = await signIn(ANA);
      expect((await testApp.send('GET', 'auth/me', { cookie })).body).toMatchObject({
        isProductOwner: true,
        membership: null,
        estate: null,
        codeStep: 'set_up',
      });
      expect((await testApp.send('GET', 'hoas', { cookie })).status).toBe(403);
      // It worked once.
      expect(await accept(token)).toMatchObject({ body: { code: 'invite_not_valid' } });
    });

    it('needs a right sign-in code, and uses it up', async () => {
      expect(await invite(ANA, sam, '000000')).toMatchObject(WRONG_CODE);
      expect(await invite(ANA, sam, '')).toMatchObject(WRONG_CODE);
      expect(testApp.emails.sent).toHaveLength(0);

      const code = await newCode();
      expect((await invite(ANA, sam, code)).status).toBe(204);
      expect(await invite('leo.cruz@hoa-hub.test', sam, code)).toMatchObject(WRONG_CODE);
      expect((await list()).invites).toHaveLength(1);
    });

    it('refuses an email that has an account already, and says which kind', async () => {
      const { hoaId } = await createHoa(testDatabase, 'Maple Grove');
      const maria = await signedInAs(testDatabase, testApp.auth, {
        name: 'Maria Lim',
        role: 'hoa_admin',
        hoaId,
      });
      expect(await invite(maria.email)).toMatchObject({
        status: 400,
        body: { fields: [{ field: 'email', message: expect.stringContaining('HOA or estate') }] },
      });
      expect(await invite(sam.email)).toMatchObject({
        status: 400,
        body: { fields: [{ field: 'email', message: 'This person is a product owner already.' }] },
      });
    });

    it('gives no power to an account made with that email after the invite was sent', async () => {
      await invite();
      await createAccount(testApp.auth, db, 'Ana Reyes');
      expect(await accept(tokenSentTo(ANA))).toMatchObject({
        status: 409,
        body: { code: 'email_has_account' },
      });
      expect(await names()).toEqual(['Sam Navarro']);
    });

    it('replaces the link when it is sent again, at most once a minute', async () => {
      await invite();
      const first = tokenSentTo(ANA);
      expect(await invite()).toMatchObject({ status: 429, body: { code: 'email_sent_recently' } });
      await aMinuteLater();
      expect((await invite()).status).toBe(204);

      expect((await list()).invites).toHaveLength(1);
      expect((await accept(first)).status).toBe(400);
      expect((await accept(tokenSentTo(ANA))).status).toBe(204);
    });

    it('keeps an invite whose email failed, to be sent again at once', async () => {
      testApp.emails.goDown();
      expect(await invite()).toMatchObject({ status: 503, body: { code: 'email_not_sent' } });
      expect((await list()).invites).toMatchObject([{ email: ANA, emailSent: false }]);
      testApp.emails.comeBack();
      expect((await invite()).status).toBe(204);
    });

    it('stops the link of an invite that is cancelled', async () => {
      await invite();
      const [open] = (await list()).invites;
      const cancel = () =>
        testApp.send('DELETE', `product-owners/invites/${String(open?.id)}`, {
          cookie: sam.cookie,
        });
      expect((await cancel()).status).toBe(204);
      expect((await cancel()).status).toBe(404);
      expect((await accept(tokenSentTo(ANA))).status).toBe(400);
      expect((await list()).invites).toEqual([]);
    });

    it('never cancels the invite of an HOA', async () => {
      const { hoaId } = await createHoa(testDatabase, 'Maple Grove');
      const maria = await signedInAs(testDatabase, testApp.auth, {
        name: 'Maria Lim',
        role: 'hoa_admin',
        hoaId,
      });
      await testApp.send('POST', 'invites', {
        cookie: maria.cookie,
        body: { email: ANA, role: 'security' },
      });
      const [guard] = await testDatabase.across((tx) => tx.select().from(invites));
      const answer = await testApp.send('DELETE', `product-owners/invites/${String(guard?.id)}`, {
        cookie: sam.cookie,
      });
      expect(answer.status).toBe(404);
      expect((await list()).invites).toEqual([]);
    });
  });

  describe('removing', () => {
    it('ends their access everywhere at once, and the invites they sent', async () => {
      const ben = await owner('Ben Cruz');
      await invite(ANA, ben);

      expect((await remove(ben.accountId)).status).toBe(204);

      expect(await names()).toEqual(['Sam Navarro']);
      expect((await testApp.send('GET', 'hoas', { cookie: ben.cookie })).status).toBe(401);
      expect((await accept(tokenSentTo(ANA))).status).toBe(400);
      await expect(
        testApp.send('POST', 'auth/sign-in', {
          body: { email: ben.email, password: 'made-up-test-password' },
        }),
      ).resolves.toMatchObject({ status: 403, body: { code: 'access_ended' } });
    });

    it('needs a right sign-in code', async () => {
      const ben = await owner('Ben Cruz');
      expect(await remove(ben.accountId, sam, '000000')).toMatchObject(WRONG_CODE);
      expect(await names()).toEqual(['Sam Navarro', 'Ben Cruz']);
    });

    it('is refused for yourself, so there is always one', async () => {
      expect(await remove(sam.accountId)).toMatchObject({
        status: 409,
        body: { code: 'own_product_owner' },
      });
      expect(await names()).toEqual(['Sam Navarro']);
    });

    it('leaves one when two remove each other at the same moment', async () => {
      const ben = await owner('Ben Cruz');
      const code = await newCode();
      const answers = await Promise.all([
        remove(ben.accountId, sam, code),
        remove(sam.accountId, ben, code),
      ]);
      expect(answers.map(({ status }) => status).toSorted((a, b) => a - b)).toEqual([204, 401]);
      expect(await db.$count(accounts, eq(accounts.isProductOwner, true))).toBe(1);
    });

    it('finds nobody who is not a Product Owner', async () => {
      const { hoaId } = await createHoa(testDatabase, 'Maple Grove');
      const maria = await signedInAs(testDatabase, testApp.auth, {
        name: 'Maria Lim',
        role: 'hoa_admin',
        hoaId,
      });
      expect((await remove(maria.accountId)).status).toBe(404);
      expect(await db.$count(sessions, eq(sessions.accountId, maria.accountId))).toBe(1);
    });

    it('lets them back in through a new invite, with a new password and a new code', async () => {
      const anaId = await addAna();
      await remove(anaId);
      await aMinuteLater();
      expect((await invite()).status).toBe(204);
      expect((await accept(tokenSentTo(ANA))).status).toBe(204);

      expect(await names()).toEqual(['Sam Navarro', 'Ana Reyes']);
      const { cookie, status } = await signIn(ANA);
      expect(status).toBe(204);
      expect((await testApp.send('GET', 'auth/me', { cookie })).body).toMatchObject({
        isProductOwner: true,
        codeStep: 'set_up',
      });
    });
  });

  it('keeps a history of every invite, arrival and removal, without emails in it', async () => {
    const anaId = await addAna();
    await remove(anaId);
    await invite('leo.cruz@hoa-hub.test');
    const [leo] = (await list()).invites;
    await testApp.send('DELETE', `product-owners/invites/${String(leo?.id)}`, {
      cookie: sam.cookie,
    });

    const by = { actorName: 'Sam Navarro', personName: null, invitedEmail: null };
    expect(await history()).toEqual({
      total: 5,
      items: [
        { ...by, action: 'product_owner_invite_cancelled' },
        { ...by, action: 'product_owner_invited' },
        { ...by, action: 'product_owner_removed', personName: 'Ana Reyes' },
        {
          ...by,
          action: 'product_owner_joined',
          actorName: 'Ana Reyes',
          personName: 'Ana Reyes',
        },
        { ...by, action: 'product_owner_invited', invitedEmail: ANA },
      ],
    });
    const stored = JSON.stringify(
      await testDatabase.across((tx) => tx.select().from(auditEntries)),
    );
    expect(stored + JSON.stringify(testApp.logged)).not.toContain('@hoa-hub.test');
  });

  it('is closed to everyone else', async () => {
    const { hoaId } = await createHoa(testDatabase, 'Maple Grove');
    const maria = await signedInAs(testDatabase, testApp.auth, {
      name: 'Maria Lim',
      role: 'hoa_admin',
      hoaId,
    });
    const tries = [
      ['GET', 'product-owners'],
      ['GET', 'product-owners/history'],
      ['POST', 'product-owners/invites'],
      ['DELETE', 'product-owners/invites/1'],
      ['POST', `product-owners/${String(sam.accountId)}/remove`],
    ] as const;
    for (const [method, path] of tries) {
      const body = method === 'POST' ? { body: {} } : {};
      expect((await testApp.send(method, path, { cookie: maria.cookie, ...body })).status).toBe(
        403,
      );
      expect((await testApp.send(method, path, body)).status).toBe(401);
    }
    // Nor can an HOA Admin invite one.
    const invited = await testApp.send('POST', 'invites', {
      cookie: maria.cookie,
      body: { email: ANA, role: 'product_owner' },
    });
    expect(invited.status).toBe(400);
  });
});
