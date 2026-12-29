import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAccount, signInCookie } from '../../test/accounts.js';
import { createHoa, requestedBy, signedInAs, type TestHoa } from '../../test/hoas.js';
import { startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { auditEntries, memberships } from './auth.schema.js';

const testDatabase = openTestDatabase();

function trail() {
  return testDatabase.across((tx) => tx.select().from(auditEntries).orderBy(auditEntries.id));
}

describe('the support view of a Product Owner', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let westwood: TestHoa;
  let sam: { accountId: number; cookie: string };
  let pedro: { accountId: number; email: string; cookie: string };
  let pedroId: number;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    greenfield = await createHoa(testDatabase, 'Greenfield Homes', ['Lot 12']);
    westwood = await createHoa(testDatabase, 'Westwood HOA', ['Lot 1']);
    const account = await createAccount(testApp.auth, testDatabase.db, 'Sam Navarro', {
      productOwner: true,
    });
    sam = { ...account, cookie: await signInCookie(testApp.auth, account.email) };
    pedro = await signedInAs(testDatabase, testApp.auth, {
      name: 'Pedro Cruz',
      role: 'hoa_member',
      hoaId: greenfield.hoaId,
      lotId: greenfield.lotIds[0] ?? 0,
    });
    const [row] = await testDatabase.across((tx) =>
      tx
        .select({ id: memberships.id })
        .from(memberships)
        .where(eq(memberships.accountId, pedro.accountId)),
    );
    pedroId = row?.id ?? 0;
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  const see = (hoaId: number, rest = '', cookie = sam.cookie) =>
    testApp.send('GET', `hoas/${String(hoaId)}/members${rest}`, { cookie });

  it('lists the HOA Admins first', async () => {
    await signedInAs(testDatabase, testApp.auth, {
      name: 'Ana Santos',
      role: 'security',
      hoaId: greenfield.hoaId,
    });
    await signedInAs(testDatabase, testApp.auth, {
      name: 'Zeny Lim',
      role: 'hoa_admin',
      hoaId: greenfield.hoaId,
    });

    const { body } = await see(greenfield.hoaId);

    expect(body).toMatchObject({
      items: [{ name: 'Zeny Lim' }, { name: 'Ana Santos' }, { name: 'Pedro Cruz' }],
    });
  });

  it("lists an HOA's people without their email or phone, and records it", async () => {
    await requestedBy(testDatabase, testApp.auth, {
      name: 'Tess Garcia',
      hoaId: greenfield.hoaId,
      lotId: greenfield.lotIds[0],
    });

    const { body } = await see(greenfield.hoaId);

    expect(body).toMatchObject({ total: 1, items: [{ name: 'Pedro Cruz', lotName: 'Lot 12' }] });
    expect(JSON.stringify(body)).not.toMatch(/email|phone/);
    expect(await trail()).toMatchObject([
      {
        hoaId: greenfield.hoaId,
        actorAccountId: sam.accountId,
        action: 'support_members_viewed',
        targetId: greenfield.hoaId,
      },
    ]);
  });

  it("records every time it opens someone's details", async () => {
    expect(await see(greenfield.hoaId, `/${String(pedroId)}`)).toMatchObject({
      status: 200,
      body: { name: 'Pedro Cruz', email: pedro.email },
    });

    expect(await trail()).toMatchObject([
      {
        hoaId: greenfield.hoaId,
        actorAccountId: sam.accountId,
        action: 'support_member_viewed',
        targetId: pedro.accountId,
      },
    ]);
  });

  it('is the only way: the pages of an HOA are not for a Product Owner', async () => {
    for (const path of ['members', 'members/own', `members/${String(pedroId)}`]) {
      expect((await testApp.send('GET', path, { cookie: sam.cookie })).status).toBe(403);
    }
  });

  it('finds nobody in the wrong HOA or in one that does not exist, and records nothing', async () => {
    expect((await see(westwood.hoaId, `/${String(pedroId)}`)).status).toBe(404);
    expect((await see(999_999)).status).toBe(404);

    expect(await trail()).toEqual([]);
  });

  it('is refused for everyone in the HOA, its admins too', async () => {
    const admin = await signedInAs(testDatabase, testApp.auth, {
      name: 'Maria Lim',
      role: 'hoa_admin',
      hoaId: greenfield.hoaId,
    });

    for (const { cookie } of [admin, pedro]) {
      expect((await see(greenfield.hoaId, '', cookie)).status).toBe(403);
      expect((await see(greenfield.hoaId, `/${String(pedroId)}`, cookie)).status).toBe(403);
    }
  });
});
