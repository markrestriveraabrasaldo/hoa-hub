import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAccount, signInCookie } from '../../test/accounts.js';
import { startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { accountCredentials } from './auth.schema.js';

const testDatabase = openTestDatabase();
const { db } = testDatabase;

describe("someone's own account", () => {
  let testApp: TestApp;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  async function signedIn(name: string, productOwner = false) {
    const account = await createAccount(testApp.auth, db, name, { productOwner });
    return { ...account, cookie: await signInCookie(testApp.auth, account.email) };
  }

  const own = (cookie: string) => testApp.send('GET', 'auth/account', { cookie });

  it('says who a Product Owner is and how they sign in, and nothing secret', async () => {
    const { cookie, email } = await signedIn('Sam Navarro', true);

    const answer = await own(cookie);

    expect(answer.status).toBe(200);
    expect(answer.body).toEqual({
      name: 'Sam Navarro',
      email,
      phone: null,
      signsInWith: { google: false, password: true },
    });
  });

  it('knows an account that only signs in with Google', async () => {
    const { cookie, accountId } = await signedIn('Ana Reyes');
    await signedIn('Ben Santos');
    await db.delete(accountCredentials);
    await db
      .insert(accountCredentials)
      .values({ ownerAccountId: accountId, providerId: 'google', providerAccountId: 'made-up' });

    await expect(own(cookie)).resolves.toMatchObject({
      body: { name: 'Ana Reyes', signsInWith: { google: true, password: false } },
    });
  });

  it('says nothing about the credentials of somebody else', async () => {
    const { cookie } = await signedIn('Ana Reyes');
    const { accountId } = await signedIn('Ben Santos');
    await db
      .insert(accountCredentials)
      .values({ ownerAccountId: accountId, providerId: 'google', providerAccountId: 'made-up' });

    await expect(own(cookie)).resolves.toMatchObject({
      body: { name: 'Ana Reyes', signsInWith: { google: false, password: true } },
    });
  });

  it('needs a session', async () => {
    await expect(testApp.send('GET', 'auth/account')).resolves.toMatchObject({ status: 401 });
  });
});
