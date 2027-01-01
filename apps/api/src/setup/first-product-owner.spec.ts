import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { codeAt, stepAt } from '../auth/one-time-codes.js';
import { createAccount } from '../../test/accounts.js';
import { startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { accountCredentials, accounts, auditEntries } from '../auth/auth.schema.js';
import { addFirstProductOwner } from './first-product-owner.js';

const OWNER = { name: 'Ana Reyes', email: 'ana.reyes@hoa-hub.test' };
const PASSWORD = 'another-made-up-password';

const testDatabase = openTestDatabase();
const { db } = testDatabase;

describe('adding the first Product Owner', () => {
  let testApp: TestApp;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    testApp.emails.sent.length = 0;
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  it('adds one Product Owner with no password, however often it runs', async () => {
    await expect(addFirstProductOwner(db, OWNER)).resolves.toBe('added');
    await expect(addFirstProductOwner(db, OWNER)).resolves.toBe('already_there');
    await expect(
      addFirstProductOwner(db, { name: 'Ben Cruz', email: 'ben.cruz@hoa-hub.test' }),
    ).resolves.toBe('already_there');

    await expect(
      db.select({ email: accounts.email, isProductOwner: accounts.isProductOwner }).from(accounts),
    ).resolves.toEqual([{ email: OWNER.email, isProductOwner: true }]);
    await expect(db.$count(accountCredentials)).resolves.toBe(0);
    await expect(
      testDatabase.across((tx) => tx.select({ action: auditEntries.action }).from(auditEntries)),
    ).resolves.toEqual([{ action: 'first_product_owner_added' }]);
  });

  it('lets them set a password by email, sign in with a code and see the HOAs', async () => {
    await addFirstProductOwner(db, OWNER);

    await testApp.send('POST', 'auth/password-reset/request', { body: { email: OWNER.email } });
    await vi.waitFor(() => {
      expect(testApp.emails.sent).toHaveLength(1);
    });
    const token = /#token=([\w-]+)/.exec(testApp.emails.sent[0]?.text ?? '')?.[1] ?? '';
    const reset = await testApp.send('POST', 'auth/password-reset', {
      body: { token, password: PASSWORD },
    });
    const signIn = await testApp.send('POST', 'auth/sign-in', {
      body: { email: OWNER.email, password: PASSWORD },
    });
    const { cookie } = signIn;
    // As every Product Owner, they set up a sign-in code before anything opens.
    const setup = await testApp.send('POST', 'auth/sign-in-code/start', { cookie, body: {} });
    const { key } = z.object({ key: z.string() }).parse(setup.body);
    await testApp.send('POST', 'auth/sign-in-code/finish', {
      cookie,
      body: { code: codeAt(key, stepAt(new Date())) },
    });
    const hoas = await testApp.send('GET', 'hoas', { cookie });

    expect([reset.status, signIn.status, hoas.status]).toEqual([204, 204, 200]);
  });

  it('gives no power to an account that already uses the email', async () => {
    const { accountId } = await createAccount(testApp.auth, db, OWNER.name, { verified: false });

    await expect(addFirstProductOwner(db, OWNER)).resolves.toBe('email_in_use');

    await expect(
      db
        .select({ isProductOwner: accounts.isProductOwner })
        .from(accounts)
        .where(eq(accounts.id, accountId)),
    ).resolves.toEqual([{ isProductOwner: false }]);
  });
});
