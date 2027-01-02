import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { TEST_PASSWORD } from '../../test/accounts.js';
import { createHoa, signedInAs } from '../../test/hoas.js';
import { type Answer, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import {
  accounts,
  auditEntries,
  backupCodes,
  estates,
  memberships,
  sessions,
  signInCodes,
  trustedBrowsers,
} from './auth.schema.js';
import { codeAt, stepAt } from './one-time-codes.js';

const testDatabase = openTestDatabase();
const { db } = testDatabase;
const setupSchema = z.object({ key: z.string(), link: z.string() });
const backupSchema = z.object({ backupCodes: z.array(z.string()) });
const CODE = 'auth/sign-in-code';
const DAY = 24 * 60 * 60 * 1000;
const NEEDED = { status: 403, body: { code: 'sign_in_code_needed' } };

/** What an authenticator app shows, `ahead` half minutes from now. */
const shown = (key: string, ahead = 0) => codeAt(key, stepAt(new Date()) + ahead);
/** Lets the next code count as new, as after half a minute. */
const forgetLastCode = () => db.update(signInCodes).set({ lastStep: 0 });

const trail = () =>
  testDatabase.across((tx) => tx.select().from(auditEntries).orderBy(auditEntries.id));

/** The sign-in-code spec. */
describe('the sign-in code of an admin', () => {
  let testApp: TestApp;
  let hoaId: number;
  let lotId: number;
  let maria: { accountId: number; email: string };

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    testApp.emails.sent.length = 0;
    testApp.logged.length = 0;
    const hoa = await createHoa(testDatabase, 'Maple Grove', ['Lot 1']);
    ({ hoaId } = hoa);
    [lotId = 0] = hoa.lotIds;
    maria = await person('Maria Lim', 'hoa_admin');
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  /** Someone who has set up nothing and whom no browser remembers. */
  async function person(name: string, role: 'hoa_admin' | 'hoa_member' | 'security') {
    const { accountId, email } = await signedInAs(testDatabase, testApp.auth, {
      name,
      role,
      hoaId,
      ...(role === 'hoa_member' ? { lotId } : {}),
    });
    await db.delete(trustedBrowsers).where(eq(trustedBrowsers.accountId, accountId));
    await db.delete(signInCodes).where(eq(signInCodes.accountId, accountId));
    await db.delete(sessions).where(eq(sessions.accountId, accountId));
    return { accountId, email };
  }

  const signIn = async ({ email }: { email: string }, browser = '') => {
    const { status, cookie } = await testApp.send('POST', 'auth/sign-in', {
      body: { email, password: TEST_PASSWORD },
    });
    expect(status).toBe(204);
    return `${cookie}; ${browser}`;
  };
  const get = (path: string, cookie: string) => testApp.send('GET', path, { cookie });
  const post = (path: string, cookie: string, body: object = {}): Promise<Answer> =>
    testApp.send('POST', path, { cookie, body });
  const step = async (cookie: string) =>
    z.object({ codeStep: z.string().nullable() }).parse((await get('auth/me', cookie)).body)
      .codeStep;
  const enter = (cookie: string, code: string, remember = false) =>
    post(`${CODE}/enter`, cookie, { code, remember });
  /** Goes through the whole setup. */
  async function setUp(cookie: string) {
    const { key, link } = setupSchema.parse((await post(`${CODE}/start`, cookie)).body);
    const done = await post(`${CODE}/finish`, cookie, { code: shown(key) });
    expect(done.status).toBe(200);
    return { key, link, codes: backupSchema.parse(done.body).backupCodes };
  }
  /** Set up on one session, and signed in on another, which still waits for the code. */
  async function waiting() {
    const first = await signIn(maria);
    const made = await setUp(first);
    await forgetLastCode();
    return { ...made, first, cookie: await signIn(maria) };
  }
  const wrongFiveTimes = async (cookie: string) => {
    for (let tries = 0; tries < 5; tries += 1) {
      // One after another: it is the fifth in a row that locks.
      await enter(cookie, 'AAAA-AAAA');
    }
  };

  async function remembered() {
    const { key, cookie } = await waiting();
    const answer = await enter(cookie, shown(key), true);
    return { key, answer, browser: answer.cookie };
  }

  describe('before it is set up', () => {
    it('opens nothing but the setup, to an admin', async () => {
      const cookie = await signIn(maria);
      expect(await step(cookie)).toBe('set_up');
      expect(await get('members', cookie)).toMatchObject(NEEDED);
      expect(await get('auth/account', cookie)).toMatchObject(NEEDED);
      expect(await get(CODE, cookie)).toMatchObject(NEEDED);
      expect(await post('invites', cookie, { email: 'a@hoa-hub.test' })).toMatchObject(NEEDED);
      // A role that the person does not have is no way to learn anything either.
      expect(await get('hoas', cookie)).toMatchObject(NEEDED);
      expect((await post('auth/sign-out', cookie)).status).toBe(204);
    });

    it('is asked of an Estate Admin and a Product Owner too', async () => {
      const rosa = await person('Rosa Garcia', 'hoa_admin');
      const [estate] = await db.insert(estates).values({ name: 'Greenwoods Estate' }).returning();
      await testDatabase.across((tx) =>
        tx
          .update(memberships)
          .set({ role: 'estate_admin', hoaId: null, estateId: estate?.id ?? 0 })
          .where(eq(memberships.accountId, rosa.accountId)),
      );
      expect(await step(await signIn(rosa))).toBe('set_up');

      const sam = await person('Sam Navarro', 'hoa_admin');
      await testDatabase.across((tx) =>
        tx.delete(memberships).where(eq(memberships.accountId, sam.accountId)),
      );
      await db.update(accounts).set({ isProductOwner: true }).where(eq(accounts.id, sam.accountId));
      expect(await step(await signIn(sam))).toBe('set_up');
    });

    it('is never asked of a resident or a guard', async () => {
      for (const role of ['hoa_member', 'security'] as const) {
        const cookie = await signIn(await person(`Juan ${role.slice(0, 3)}`, role));
        expect(await step(cookie)).toBeNull();
        expect((await get('auth/account', cookie)).status).toBe(200);
        expect((await post(`${CODE}/start`, cookie)).status).toBe(403);
      }
    });
  });

  describe('setting it up', () => {
    it('gives a key and 8 backup codes, opens the session and tells the owner', async () => {
      const cookie = await signIn(maria);
      const { key, link, codes } = await setUp(cookie);

      expect(link).toContain(`secret=${key}`);
      expect(link).toContain('localhost:maria.lim%40hoa-hub.test');
      expect(new Set(codes).size).toBe(8);
      expect(codes[0]).toMatch(/^[2-9A-Z]{4}-[2-9A-Z]{4}$/);
      expect(await step(cookie)).toBeNull();
      expect((await get('members', cookie)).status).toBe(200);
      expect((await get(CODE, cookie)).body).toEqual({ isOn: true, backupCodesLeft: 8 });
      await vi.waitFor(() => {
        expect(testApp.emails.sentTo(maria.email).at(-1)?.subject).toBe(
          'Your HOA Hub sign-in code is set up',
        );
      });
      expect(await trail()).toMatchObject([
        { action: 'sign_in_code_set_up', hoaId, targetId: maria.accountId },
      ]);
    });

    it('keeps no key and no code that anyone can read, and logs neither', async () => {
      const { key, codes } = await setUp(await signIn(maria));
      const stored = JSON.stringify([
        await db.select().from(signInCodes),
        await db.select().from(backupCodes),
        testApp.logged,
      ]);
      for (const secret of [key, ...codes, ...codes.map((code) => code.replace('-', ''))]) {
        expect(stored).not.toContain(secret);
      }
    });

    it('gives the same key when the page loads again, and another one to another session', async () => {
      const cookie = await signIn(maria);
      const keyFor = async (session: string) =>
        setupSchema.parse((await post(`${CODE}/start`, session)).body).key;
      const key = await keyFor(cookie);
      expect(await keyFor(cookie)).toBe(key);
      expect(await keyFor(await signIn(maria))).not.toBe(key);
      // Which took the place of the first.
      expect((await post(`${CODE}/finish`, cookie, { code: shown(key) })).status).toBe(400);
    });

    it('needs a right first code', async () => {
      const cookie = await signIn(maria);
      const { key } = setupSchema.parse((await post(`${CODE}/start`, cookie)).body);
      for (const code of [shown(key, 5), 'nonsense']) {
        expect(await post(`${CODE}/finish`, cookie, { code })).toMatchObject({
          status: 400,
          body: { fields: [{ field: 'code' }] },
        });
      }
      expect(await step(cookie)).toBe('set_up');
      expect((await enter(cookie, shown(key))).status).toBe(400);
    });
  });

  describe('signing in with it', () => {
    it('opens nothing until the code is right', async () => {
      const { key, cookie } = await waiting();
      expect(await step(cookie)).toBe('enter');
      expect(await get('members', cookie)).toMatchObject(NEEDED);
      expect(await enter(cookie, shown(key, 5))).toMatchObject({
        status: 400,
        body: { fields: [{ field: 'code' }] },
      });
      expect(await get('members', cookie)).toMatchObject(NEEDED);

      // With the space that some apps show in it.
      const code = shown(key);
      expect((await enter(cookie, `${code.slice(0, 3)} ${code.slice(3)}`)).status).toBe(204);
      expect(await step(cookie)).toBeNull();
      expect((await get('members', cookie)).status).toBe(200);
    });

    it('takes each code once, also when it is sent twice at the same moment', async () => {
      const { key, cookie } = await waiting();
      const other = await signIn(maria);
      const code = shown(key);
      const answers = await Promise.all([enter(cookie, code), enter(other, code)]);
      expect(answers.map(({ status }) => status).toSorted((a, b) => a - b)).toEqual([204, 400]);
    });

    it('takes a backup code once', async () => {
      const { cookie, codes, first } = await waiting();
      const [code = ''] = codes;
      expect((await enter(cookie, code.toLowerCase())).status).toBe(204);
      expect((await get(CODE, first)).body).toEqual({ isOn: true, backupCodesLeft: 7 });
      expect((await enter(await signIn(maria), code)).status).toBe(400);
    });

    it('can’t be got around by setting it up again', async () => {
      const { cookie, key, first } = await waiting();
      expect(await post(`${CODE}/start`, cookie)).toMatchObject(NEEDED);
      // Not even while the owner is moving to a new phone.
      const moved = await post(`${CODE}/start`, first, { code: shown(key) });
      const { key: newKey } = setupSchema.parse(moved.body);
      expect(await post(`${CODE}/finish`, cookie, { code: shown(newKey) })).toMatchObject(NEEDED);
      expect(await post(`${CODE}/backup-codes`, cookie, { code: '000000' })).toMatchObject(NEEDED);
    });

    it('doesn’t take the codes of someone else', async () => {
      const liza = await person('Liza Tan', 'hoa_admin');
      const { codes, key } = await setUp(await signIn(liza));
      await forgetLastCode();
      const { cookie } = await waiting();
      expect((await enter(cookie, codes[0] ?? '')).status).toBe(400);
      expect((await enter(cookie, shown(key))).status).toBe(400);
    });

    it('locks after five wrong codes, tells the owner, and opens again after 15 minutes', async () => {
      const { key, cookie } = await waiting();
      await wrongFiveTimes(cookie);
      expect(await enter(cookie, shown(key))).toMatchObject({
        status: 429,
        body: { code: 'sign_in_code_locked' },
      });
      await vi.waitFor(() => {
        expect(testApp.emails.sentTo(maria.email).at(-1)?.subject).toMatch(/wrong sign-in codes/);
      });
      expect((await trail()).at(-1)).toMatchObject({ action: 'sign_in_code_locked', hoaId });

      await db
        .update(signInCodes)
        .set({ lockedUntil: sql`${signInCodes.lockedUntil} - interval '15 minutes'` });
      expect((await enter(cookie, 'AAAA-AAAA')).status).toBe(400);
      expect((await enter(cookie, shown(key))).status).toBe(204);
    });

    it('counts wrong codes that arrive together', async () => {
      const { key, cookie } = await waiting();
      await Promise.all(Array.from({ length: 8 }, () => enter(cookie, 'AAAA-AAAA')));
      expect((await enter(cookie, shown(key))).status).toBe(429);
    });
  });

  describe('a browser that is remembered', () => {
    it('is not asked again for 30 days, and only that one', async () => {
      const { answer, browser } = await remembered();
      expect(answer.setCookie[0]).toMatch(
        /^hoa-hub\.browser=[\w-]{43}; Path=\/api; Max-Age=2592000; HttpOnly; SameSite=Lax$/,
      );
      expect((await get('members', await signIn(maria, browser))).status).toBe(200);
      expect(await step(await signIn(maria))).toBe('enter');
      expect(await step(await signIn(maria, 'hoa-hub.browser=made-up'))).toBe('enter');

      await db.update(trustedBrowsers).set({ expiresAt: new Date(Date.now() - 1000) });
      expect(await step(await signIn(maria, browser))).toBe('enter');
    });

    it('is no use for another admin', async () => {
      const { browser } = await remembered();
      const liza = await person('Liza Tan', 'hoa_admin');
      await setUp(await signIn(liza));
      expect(await step(await signIn(liza, browser))).toBe('enter');
    });

    it('remembers every admin who uses it, each for their own 30 days', async () => {
      const { browser } = await remembered();
      await db
        .update(trustedBrowsers)
        .set({ expiresAt: new Date(Date.now() + DAY) })
        .where(eq(trustedBrowsers.accountId, maria.accountId));
      const liza = await person('Liza Tan', 'hoa_admin');
      const { key } = await setUp(await signIn(liza));
      await forgetLastCode();
      const answer = await enter(await signIn(liza, browser), shown(key), true);

      expect(answer.cookie).not.toBe(browser);
      expect(await step(await signIn(maria, answer.cookie))).toBeNull();
      expect(await step(await signIn(liza, answer.cookie))).toBeNull();
      // The cookie from before opens nothing any more.
      expect(await step(await signIn(maria, browser))).toBe('enter');

      // Hers did not get longer.
      const [hers] = await db
        .select()
        .from(trustedBrowsers)
        .where(eq(trustedBrowsers.accountId, maria.accountId));
      expect(hers?.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + DAY);
      expect(await db.$count(trustedBrowsers, eq(trustedBrowsers.accountId, liza.accountId))).toBe(
        1,
      );
    });

    it('moves nobody when the code is wrong or the box is not ticked', async () => {
      const { browser } = await remembered();
      const liza = await person('Liza Tan', 'hoa_admin');
      const { key } = await setUp(await signIn(liza));
      await forgetLastCode();
      const cookie = await signIn(liza, browser);
      expect((await enter(cookie, 'AAAA-AAAA', true)).status).toBe(400);
      expect((await enter(cookie, shown(key))).status).toBe(204);
      expect(await step(await signIn(maria, browser))).toBeNull();
      expect(await step(await signIn(liza, browser))).toBe('enter');
    });

    it('is asked again after the code moves to a new phone', async () => {
      const { key, browser } = await remembered();
      const cookie = await signIn(maria, browser);
      await forgetLastCode();
      const { key: newKey } = setupSchema.parse(
        (await post(`${CODE}/start`, cookie, { code: shown(key) })).body,
      );
      expect((await post(`${CODE}/finish`, cookie, { code: shown(newKey) })).status).toBe(200);
      expect(await step(await signIn(maria, browser))).toBe('enter');
    });
  });

  describe('a new phone and new backup codes', () => {
    it('needs a code, and the old phone works until the new one has shown one', async () => {
      const { key, first, codes, cookie } = await waiting();
      expect((await post(`${CODE}/start`, first)).status).toBe(400);
      const [backup = '', unused = ''] = codes;
      const { key: newKey } = setupSchema.parse(
        (await post(`${CODE}/start`, first, { code: backup })).body,
      );
      expect((await enter(cookie, shown(key))).status).toBe(204);
      expect((await post(`${CODE}/finish`, first, { code: shown(newKey) })).status).toBe(200);

      await forgetLastCode();
      const later = await signIn(maria);
      expect((await enter(later, shown(key))).status).toBe(400);
      expect((await enter(later, unused)).status).toBe(400);
      expect((await enter(later, shown(newKey))).status).toBe(204);
    });

    it('replaces the backup codes, for someone who has a code', async () => {
      const { key, first, codes, cookie } = await waiting();
      expect((await post(`${CODE}/backup-codes`, first, { code: 'nonsense' })).status).toBe(400);
      const answer = await post(`${CODE}/backup-codes`, first, { code: shown(key) });
      const { backupCodes: made } = backupSchema.parse(answer.body);
      expect(made).toHaveLength(8);
      expect((await enter(cookie, codes[0] ?? '')).status).toBe(400);
      expect((await enter(cookie, made[0] ?? '')).status).toBe(204);
    });
  });

  describe('turning it off for someone who lost everything', () => {
    let sam: string;
    let samsEmail: string;

    beforeEach(async () => {
      const owner = await person('Sam Navarro', 'hoa_admin');
      await testDatabase.across((tx) =>
        tx.delete(memberships).where(eq(memberships.accountId, owner.accountId)),
      );
      await db
        .update(accounts)
        .set({ isProductOwner: true })
        .where(eq(accounts.id, owner.accountId));
      samsEmail = owner.email;
      sam = await signIn(owner);
      await setUp(sam);
    });

    it('signs them out, and they set up a new one', async () => {
      const { first, cookie } = await waiting();
      expect(
        (await post(`${CODE}/turn-off`, sam, { email: 'Maria.Lim@hoa-hub.test ' })).status,
      ).toBe(204);
      expect((await get('auth/me', first)).status).toBe(401);
      expect((await get('auth/me', cookie)).status).toBe(401);
      const again = await signIn(maria);
      expect(await step(again)).toBe('set_up');
      expect(await get('members', again)).toMatchObject(NEEDED);
      expect((await trail()).at(-1)).toMatchObject({
        action: 'sign_in_code_turned_off',
        hoaId,
        targetId: maria.accountId,
      });
      await vi.waitFor(() => {
        expect(testApp.emails.sentTo(maria.email).at(-1)?.subject).toMatch(/turned off/);
      });
    });

    it('is only for a Product Owner, and not for their own', async () => {
      const { first } = await waiting();
      expect((await post(`${CODE}/turn-off`, first, { email: samsEmail })).status).toBe(403);
      for (const email of [samsEmail, 'nobody@hoa-hub.test']) {
        expect(await post(`${CODE}/turn-off`, sam, { email })).toMatchObject({
          status: 400,
          body: { fields: [{ field: 'email' }] },
        });
      }
    });
  });

  it('stays when the admin is removed, and goes when their details are erased', async () => {
    const { first } = await waiting();
    const liza = await person('Liza Tan', 'hoa_admin');
    await setUp(await signIn(liza));
    const [place] = await testDatabase.across((tx) =>
      tx.select().from(memberships).where(eq(memberships.accountId, liza.accountId)),
    );
    const act = async (what: 'remove' | 'erase') =>
      (await post(`members/${String(place?.id)}/${what}`, first)).status;
    const left = () =>
      Promise.all([
        db.$count(signInCodes, eq(signInCodes.accountId, liza.accountId)),
        db.$count(backupCodes, eq(backupCodes.accountId, liza.accountId)),
      ]);

    // Someone with their password can't set up a new one when they come back.
    expect(await act('remove')).toBe(204);
    expect(await left()).toEqual([1, 8]);

    expect(await act('erase')).toBe(204);
    expect(await left()).toEqual([0, 0]);
  });
});
