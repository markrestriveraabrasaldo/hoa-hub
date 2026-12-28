import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHoa, requestedBy, signedInAs, type TestHoa } from '../../test/hoas.js';
import { type Answer, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { auditEntries, memberships } from './auth.schema.js';

const testDatabase = openTestDatabase();

async function membershipOf({ accountId }: { accountId: number }) {
  const [row] = await testDatabase.across((tx) =>
    tx.select().from(memberships).where(eq(memberships.accountId, accountId)),
  );
  if (row === undefined) {
    throw new Error('This account has no membership.');
  }
  return row;
}

describe('the members of an HOA', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let westwood: TestHoa;
  let admin: { accountId: number; cookie: string };
  let pedro: { accountId: number; cookie: string };

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    greenfield = await createHoa(testDatabase, 'Greenfield Homes', ['Lot 14', 'Lot 2']);
    westwood = await createHoa(testDatabase, 'Westwood HOA', ['Lot 12']);
    admin = await signedInAs(testDatabase, testApp.auth, {
      name: 'Maria Lim',
      role: 'hoa_admin',
      hoaId: greenfield.hoaId,
    });
    pedro = await member('Pedro Cruz', greenfield);
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  function member(name: string, hoa: TestHoa, lot = 0) {
    return signedInAs(testDatabase, testApp.auth, {
      name,
      role: 'hoa_member',
      hoaId: hoa.hoaId,
      lotId: hoa.lotIds[lot] ?? 0,
    });
  }

  async function change(
    person: { accountId: number },
    residency: string,
    cookie = admin.cookie,
  ): Promise<Answer> {
    const { id } = await membershipOf(person);
    return testApp.send('PATCH', `members/${String(id)}`, { body: { residency }, cookie });
  }

  it("lists only the HOA's own approved residents, lot by lot", async () => {
    await member('Ana Reyes', greenfield, 1);
    await member('Ana Westwood', westwood);
    await requestedBy(testDatabase, testApp.auth, {
      name: 'Tess Garcia',
      hoaId: greenfield.hoaId,
      lotId: greenfield.lotIds[0],
    });

    const { body } = await testApp.send('GET', 'members', { cookie: admin.cookie });

    expect(body).toMatchObject({
      total: 2,
      items: [
        { name: 'Ana Reyes', lotName: 'Lot 2', residency: 'owner' },
        { name: 'Pedro Cruz', lotName: 'Lot 14', residency: 'owner' },
      ],
    });
  });

  it('lets an HOA Admin change an owner to a tenant, on the audit trail once', async () => {
    expect((await change(pedro, 'tenant')).status).toBe(204);
    expect((await change(pedro, 'tenant')).status).toBe(204);

    expect((await membershipOf(pedro)).residency).toBe('tenant');
    const trail = await testDatabase.across((tx) => tx.select().from(auditEntries));
    expect(trail).toMatchObject([
      {
        hoaId: greenfield.hoaId,
        actorAccountId: admin.accountId,
        action: 'residency_changed',
        targetId: pedro.accountId,
        details: { from: 'owner', to: 'tenant' },
      },
    ]);
  });

  it('refuses a member who tries to change their own', async () => {
    expect((await change(pedro, 'tenant', pedro.cookie)).status).toBe(403);
    expect((await testApp.send('GET', 'members', { cookie: pedro.cookie })).status).toBe(403);
    expect((await membershipOf(pedro)).residency).toBe('owner');
  });

  it('refuses anything but owner or tenant, and any other field', async () => {
    const { id } = await membershipOf(pedro);
    const send = (body: object) =>
      testApp.send('PATCH', `members/${String(id)}`, { body, cookie: admin.cookie });

    expect((await send({ residency: 'guest' })).status).toBe(400);
    expect((await send({ residency: 'tenant', role: 'hoa_admin' })).status).toBe(400);
    expect(await membershipOf(pedro)).toMatchObject({ residency: 'owner', role: 'hoa_member' });
  });

  it('finds no member of another HOA, no admin and nobody who is still waiting', async () => {
    const ana = await member('Ana Westwood', westwood);
    const tess = await requestedBy(testDatabase, testApp.auth, {
      name: 'Tess Garcia',
      hoaId: greenfield.hoaId,
      lotId: greenfield.lotIds[0],
    });

    for (const person of [ana, tess, admin]) {
      expect((await change(person, 'tenant')).status).toBe(404);
    }
    expect((await membershipOf(ana)).residency).toBe('owner');
  });
});
