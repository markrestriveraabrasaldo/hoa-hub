import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHoa, requestedBy, signedInAs, type TestHoa } from '../../test/hoas.js';
import { type Answer, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { accounts, auditEntries, memberships } from './auth.schema.js';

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

  async function look(person: { accountId: number }, cookie: string): Promise<Answer> {
    const { id } = await membershipOf(person);
    return testApp.send('GET', `members/${String(id)}`, { cookie });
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

  async function found(search: string, cookie = admin.cookie, group = 'residents') {
    const query = new URLSearchParams({ group, search }).toString();
    return testApp.send('GET', `members?${query}`, { cookie });
  }

  describe('searched', () => {
    beforeEach(async () => {
      await member('Ana Reyes', greenfield, 1);
      await member('Ana Reyes-Tan', await createHoa(testDatabase, 'Riverside Homes', ['Lot 12']));
    });

    it('finds people by a part of their name or by their lot', async () => {
      const ana = { total: 1, items: [{ name: 'Ana Reyes', lotName: 'Lot 2' }] };

      expect((await found('reY')).body).toMatchObject(ana);
      expect((await found('  reyes   ana ')).body).toMatchObject(ana);
      expect((await found('lot 2')).body).toMatchObject(ana);
      expect((await found('ana 2')).body).toMatchObject(ana);
      expect((await found('')).body).toMatchObject({ total: 2 });
    });

    it('finds nobody of another HOA or group, and nobody when one word does not match', async () => {
      const nobody = { total: 0, items: [] };

      expect((await found('ana 14')).body).toEqual(nobody);
      expect((await found('ana 12')).body).toEqual(nobody);
      expect((await found('%')).body).toEqual(nobody);
      expect((await found('ana', admin.cookie, 'removed')).body).toEqual(nobody);
    });

    it('counts all that match, over the pages', async () => {
      await member('Ana Santos', greenfield);

      const { body } = await testApp.send('GET', 'members?search=ana&pageSize=1&page=2', {
        cookie: admin.cookie,
      });

      expect(body).toMatchObject({ total: 2, items: [{ name: 'Ana Santos' }] });
    });

    it('refuses a member, a text that is too long, and a search for guards and admins', async () => {
      expect((await found('ana', pedro.cookie)).status).toBe(403);
      expect((await found('a'.repeat(101))).status).toBe(400);
      expect((await found('maria', admin.cookie, 'guards_and_admins')).status).toBe(400);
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

  describe('one person', () => {
    let guard: { accountId: number; email: string; cookie: string };

    beforeEach(async () => {
      guard = await signedInAs(testDatabase, testApp.auth, {
        name: 'Rico Santos',
        role: 'security',
        hoaId: greenfield.hoaId,
      });
      await testDatabase.db
        .update(accounts)
        .set({ phone: '09170000000' })
        .where(eq(accounts.id, pedro.accountId));
    });

    const PEDRO = {
      name: 'Pedro Cruz',
      email: 'pedro.cruz@hoa-hub.test',
      phone: '09170000000',
      lotName: 'Lot 14',
      residency: 'owner',
    };

    it('is shown to themselves in full', async () => {
      expect(await testApp.send('GET', 'members/own', { cookie: pedro.cookie })).toMatchObject({
        status: 200,
        body: PEDRO,
      });
      expect((await look(pedro, pedro.cookie)).body).toMatchObject(PEDRO);
      expect(
        (await testApp.send('GET', 'members/own', { cookie: guard.cookie })).body,
      ).toMatchObject({ name: 'Rico Santos', email: guard.email, role: 'security', lotName: null });
    });

    it("is shown in full to their HOA's admins", async () => {
      expect((await look(pedro, admin.cookie)).body).toMatchObject(PEDRO);
    });

    it('does not exist for a neighbour, not even on the same lot', async () => {
      const ana = await member('Ana Reyes', greenfield);

      const answer = await look(pedro, ana.cookie);

      expect(answer.status).toBe(404);
      expect(answer.body).toEqual(
        (await testApp.send('GET', 'members/999999', { cookie: ana.cookie })).body,
      );
    });

    it('is only a name and a lot to a guard, who can list nobody', async () => {
      expect((await look(pedro, guard.cookie)).body).toEqual({
        name: 'Pedro Cruz',
        lotName: 'Lot 14',
      });
      expect((await look(admin, guard.cookie)).status).toBe(404);
      expect((await testApp.send('GET', 'members', { cookie: guard.cookie })).status).toBe(403);
    });

    it('does not exist for an admin, a member or a guard of another HOA', async () => {
      const roles = ['hoa_admin', 'hoa_member', 'security'] as const;
      for (const [index, role] of roles.entries()) {
        const outsider = await signedInAs(testDatabase, testApp.auth, {
          name: `Outsider ${String.fromCodePoint(65 + index)}`,
          role,
          hoaId: westwood.hoaId,
          ...(role === 'hoa_member' ? { lotId: westwood.lotIds[0] ?? 0 } : {}),
        });
        expect((await look(pedro, outsider.cookie)).status).toBe(404);
      }
    });

    it('does not exist while they are only asking to join', async () => {
      const tess = await requestedBy(testDatabase, testApp.auth, {
        name: 'Tess Garcia',
        hoaId: greenfield.hoaId,
        lotId: greenfield.lotIds[0],
      });

      expect((await look(tess, admin.cookie)).status).toBe(404);
    });
  });

  it('lists the guards and admins apart, and marks the one who is looking', async () => {
    await signedInAs(testDatabase, testApp.auth, {
      name: 'Rico Santos',
      role: 'security',
      hoaId: greenfield.hoaId,
    });

    const { body } = await testApp.send('GET', 'members?group=guards_and_admins', {
      cookie: admin.cookie,
    });

    expect(body).toMatchObject({
      total: 2,
      items: [
        { name: 'Maria Lim', role: 'hoa_admin', isYou: true },
        { name: 'Rico Santos', role: 'security', isYou: false },
      ],
    });
  });
});
