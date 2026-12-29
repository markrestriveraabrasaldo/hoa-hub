import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAccount, signInCookie } from '../../test/accounts.js';
import { createHoa, signedInAs } from '../../test/hoas.js';
import { type Answer, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { areas, hoas, type MembershipRole } from './auth.schema.js';

// `beforeEach` makes its village first, so the id is always the first one.
const NEW_HOA = { name: 'Greenfield Homes', adminEmail: 'ana.reyes@hoa-hub.test', areaId: 1 };

const testDatabase = openTestDatabase();
const { db } = testDatabase;

function idIn(answer: Answer): number {
  const { body } = answer;
  if (typeof body === 'object' && body !== null && 'id' in body && typeof body.id === 'number') {
    return body.id;
  }
  throw new Error('The answer holds no id.');
}

function countHoas(): Promise<number> {
  return testDatabase.across((tx) => tx.$count(hoas));
}

describe('setting up HOAs', () => {
  let testApp: TestApp;
  let owner: string;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    testApp.emails.sent.length = 0;
    testApp.emails.comeBack();
    await db.insert(areas).values({ kind: 'village', name: 'Greenfield' });
    const { email } = await createAccount(testApp.auth, db, 'Sam Navarro', { productOwner: true });
    owner = await signInCookie(testApp.auth, email);
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  function create(body: object = NEW_HOA, cookie = owner): Promise<Answer> {
    return testApp.send('POST', 'hoas', { body, cookie });
  }

  function details(id: number): Promise<Answer> {
    return testApp.send('GET', `hoas/${String(id)}`, { cookie: owner });
  }

  it('creates the HOA with its own join link and emails its first admin an invite', async () => {
    const answer = await create();

    expect(answer).toMatchObject({ status: 201, body: { emailSent: true } });
    expect((await details(idIn(answer))).body).toMatchObject({
      name: 'Greenfield Homes',
      adminCount: 0,
      areas: [{ id: 1, name: 'Greenfield', estateName: null }],
      joinLink: expect.stringMatching(/^http:\/\/localhost:5173\/join\/[0-9a-f]{32}$/) as unknown,
      adminInvites: [{ email: NEW_HOA.adminEmail, role: 'hoa_admin', emailSent: true }],
    });
    expect(testApp.emails.sentTo(NEW_HOA.adminEmail)).toMatchObject([
      { subject: 'You are invited to Greenfield Homes on HOA Hub' },
    ]);
  });

  it('makes the person who accepts the first HOA Admin', async () => {
    const id = idIn(await create());
    const text = testApp.emails.sent[0]?.text ?? '';
    const token = /#token=([\w-]+)/.exec(text)?.[1] ?? '';

    await testApp.send('POST', 'invites/accept', {
      body: { token, name: 'Ana Reyes', password: 'a-made-up-password' },
    });

    expect((await details(id)).body).toMatchObject({ adminCount: 1, adminInvites: [] });
  });

  it('keeps the HOA when the email fails, says so, and can invite again', async () => {
    testApp.emails.goDown();
    const answer = await create();
    expect(answer).toMatchObject({ status: 201, body: { emailSent: false } });
    const id = idIn(answer);
    expect((await details(id)).body).toMatchObject({ adminInvites: [{ emailSent: false }] });

    testApp.emails.comeBack();
    const again = await testApp.send('POST', `hoas/${String(id)}/admin-invites`, {
      body: { email: NEW_HOA.adminEmail },
      cookie: owner,
    });

    expect(again.status).toBe(204);
    expect(testApp.emails.sent).toHaveLength(1);
    expect((await details(id)).body).toMatchObject({ adminInvites: [{ emailSent: true }] });
  });

  it('makes one HOA for a double click', async () => {
    const [first, second] = await Promise.all([create(), create()]);

    expect(idIn(first)).toBe(idIn(second));
    await expect(countHoas()).resolves.toBe(1);
    expect(testApp.emails.sent).toHaveLength(1);
  });

  it('makes no HOA for an area that belongs to another one', async () => {
    await create();

    const second = await create({ ...NEW_HOA, name: 'Second Homes' });

    expect(second).toMatchObject({ status: 409, body: { code: 'area_owned' } });
    await expect(countHoas()).resolves.toBe(1);
    expect(testApp.emails.sent).toHaveLength(1);
  });

  it.each<[string, MembershipRole]>([
    ['an HOA Admin', 'hoa_admin'],
    ['a member', 'hoa_member'],
    ['a guard', 'security'],
  ])('refuses %s every route', async (_, role) => {
    const { hoaId, lotIds } = await createHoa(testDatabase, 'WC Village 3', ['Lot 1']);
    const { cookie } = await signedInAs(testDatabase, testApp.auth, {
      name: 'Liza Tan',
      role,
      hoaId,
      ...(role === 'hoa_member' ? { lotId: lotIds[0] ?? 0 } : {}),
    });

    expect((await create(NEW_HOA, cookie)).status).toBe(403);
    expect((await testApp.send('GET', 'hoas', { cookie })).status).toBe(403);
    const own = `hoas/${String(hoaId)}`;
    expect((await testApp.send('GET', own, { cookie })).status).toBe(403);
    const body = { email: NEW_HOA.adminEmail };
    expect((await testApp.send('POST', `${own}/admin-invites`, { body, cookie })).status).toBe(403);
    await expect(countHoas()).resolves.toBe(1);
    expect(testApp.emails.sent).toEqual([]);
  });

  it('lists every HOA by name with how many admins it has, a page at a time', async () => {
    const wc = await createHoa(testDatabase, 'WC Village 3');
    await createHoa(testDatabase, 'Greenfield Village');
    await signedInAs(testDatabase, testApp.auth, {
      name: 'Liza Tan',
      role: 'hoa_admin',
      hoaId: wc.hoaId,
    });
    await signedInAs(testDatabase, testApp.auth, {
      name: 'Rico Santos',
      role: 'security',
      hoaId: wc.hoaId,
    });

    const all = await testApp.send('GET', 'hoas', { cookie: owner });
    const second = await testApp.send('GET', 'hoas?page=2&pageSize=1', { cookie: owner });

    expect(all.body).toMatchObject({
      items: [
        { name: 'Greenfield Village', adminCount: 0 },
        { name: 'WC Village 3', adminCount: 1 },
      ],
      total: 2,
    });
    expect(second.body).toMatchObject({ items: [{ name: 'WC Village 3' }], total: 2 });
    expect(JSON.stringify(all.body)).not.toContain('Liza');
    const found = await testApp.send('GET', 'hoas?search=green', { cookie: owner });
    expect(found.body).toMatchObject({ items: [{ name: 'Greenfield Village' }], total: 1 });
  });

  it('puts HOA 2 before HOA 10', async () => {
    for (const name of ['HOA 10', 'HOA 2']) {
      await createHoa(testDatabase, name);
    }

    expect((await testApp.send('GET', 'hoas', { cookie: owner })).body).toMatchObject({
      items: [{ name: 'HOA 2' }, { name: 'HOA 10' }],
    });
  });

  it("does not show a Product Owner the invites an HOA's own admin sent", async () => {
    const { hoaId } = await createHoa(testDatabase, 'WC Village 3');
    const admin = await signedInAs(testDatabase, testApp.auth, {
      name: 'Liza Tan',
      role: 'hoa_admin',
      hoaId,
    });
    await testApp.send('POST', 'invites', {
      body: { email: NEW_HOA.adminEmail, role: 'hoa_admin' },
      cookie: admin.cookie,
    });

    expect((await details(hoaId)).body).toMatchObject({ adminCount: 1, adminInvites: [] });
  });

  it('answers "not found" for an HOA that does not exist', async () => {
    expect((await details(999)).status).toBe(404);
    const invited = await testApp.send('POST', 'hoas/999/admin-invites', {
      body: { email: NEW_HOA.adminEmail },
      cookie: owner,
    });
    expect(invited.status).toBe(404);
  });

  it('refuses an empty name, a name over 100 characters, a bad email and no area', async () => {
    expect(await create({ name: ' ', adminEmail: 'nope' })).toMatchObject({
      status: 400,
      body: { fields: [{ field: 'name' }, { field: 'adminEmail' }, { field: 'areaId' }] },
    });
    expect((await create({ ...NEW_HOA, name: 'x'.repeat(101) })).status).toBe(400);
  });
});
