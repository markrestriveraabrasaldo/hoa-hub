import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createAccount, signInCookie } from '../../test/accounts.js';
import { createHoa, requestedBy, signedInAs, type TestHoa } from '../../test/hoas.js';
import { type Answer, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { AUDIT_ACTIONS, recordAccountEvent } from './audit.js';
import { accounts, auditEntries, memberships } from './auth.schema.js';

interface Person {
  readonly accountId: number;
  readonly email: string;
  readonly cookie: string;
}

/** What a list answers with. The tests look at the rest of each item themselves. */
const listSchema = z.object({
  items: z.array(z.looseObject({ id: z.number(), action: z.string().optional() })),
  total: z.number(),
});
type List = z.infer<typeof listSchema>;

const testDatabase = openTestDatabase();

async function placeOf({ accountId }: { accountId: number }): Promise<string> {
  const [row] = await testDatabase.across((tx) =>
    tx.select({ id: memberships.id }).from(memberships).where(eq(memberships.accountId, accountId)),
  );
  return String(row?.id ?? 0);
}

describe('the audit trail', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let westwood: TestHoa;
  let maria: Person;
  let pedro: Person;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    testApp.emails.sent.length = 0;
    greenfield = await createHoa(testDatabase, 'Greenfield Homes', ['Lot 12']);
    westwood = await createHoa(testDatabase, 'Westwood HOA', ['Lot 1']);
    maria = await signedInAs(testDatabase, testApp.auth, {
      name: 'Maria Lim',
      role: 'hoa_admin',
      hoaId: greenfield.hoaId,
    });
    pedro = await signedInAs(testDatabase, testApp.auth, {
      name: 'Pedro Cruz',
      role: 'hoa_member',
      hoaId: greenfield.hoaId,
      lotId: greenfield.lotIds[0] ?? 0,
    });
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  const post = (path: string, cookie?: string, body?: object): Promise<Answer> =>
    testApp.send('POST', path, {
      ...(cookie === undefined ? {} : { cookie }),
      ...(body === undefined ? {} : { body }),
    });

  async function trail(cookie = maria.cookie, query = ''): Promise<List> {
    const { status, body } = await testApp.send('GET', `audit-trail${query}`, { cookie });
    expect(status).toBe(200);
    return listSchema.parse(body);
  }

  /** The token in the newest link to this page. Some emails go out after the answer, so it may take a moment. */
  function tokenSentTo(email: string, page: 'invite' | 'reset-password'): Promise<string> {
    return vi.waitFor(() => {
      const texts = testApp.emails.sentTo(email).map(({ text }) => text);
      const token = new RegExp(`/${page}#token=([\\w-]+)`).exec(texts.join('\n'))?.[1];
      if (token === undefined) {
        throw new Error('That email has not been sent yet.');
      }
      return token;
    });
  }

  it('records every listed event, with who did it to whom, newest first', async () => {
    const lotId = greenfield.lotIds[0];
    const { hoaId } = greenfield;
    const ben = await requestedBy(testDatabase, testApp.auth, { name: 'Ben Santos', hoaId, lotId });
    const tess = await requestedBy(testDatabase, testApp.auth, {
      name: 'Tess Garcia',
      hoaId,
      lotId,
    });
    const owner = await createAccount(testApp.auth, testDatabase.db, 'Sam Navarro', {
      productOwner: true,
    });
    const sam = await signInCookie(testApp.auth, owner.email);
    const guard = 'rico.santos@hoa-hub.test';

    await post(`member-requests/${String(ben.requestId)}/approve`, maria.cookie);
    await post(`member-requests/${String(tess.requestId)}/reject`, maria.cookie);
    await testApp.send('PATCH', `members/${await placeOf(pedro)}`, {
      cookie: maria.cookie,
      body: { residency: 'tenant' },
    });
    await post('invites', maria.cookie, { email: guard, role: 'security' });
    await post('invites/accept', undefined, {
      token: await tokenSentTo(guard, 'invite'),
      name: 'Rico Santos',
      password: 'another-made-up-one',
    });
    for (let tries = 0; tries < 5; tries += 1) {
      // One after another: it is the fifth in a row that locks.
      await post('auth/sign-in', undefined, { email: ben.email, password: 'wrong-password' });
    }
    await post('auth/password-reset/request', undefined, { email: ben.email });
    await post('auth/password-reset', undefined, {
      token: await tokenSentTo(ben.email, 'reset-password'),
      password: 'another-made-up-one',
    });
    await testDatabase.across(async (tx) => {
      const liza = await tx
        .insert(accounts)
        .values({ name: 'Liza Tan', email: 'liza@hoa-hub.test' })
        .returning();
      const accountId = liza[0]?.id ?? 0;
      await tx
        .insert(memberships)
        .values({ accountId, hoaId, role: 'hoa_admin', status: 'active' });
      // The sign-in-code spec has these happen for real.
      for (const action of [
        AUDIT_ACTIONS.signInCodeSetUp,
        AUDIT_ACTIONS.signInCodeLocked,
        AUDIT_ACTIONS.signInCodeTurnedOff,
        // `two-places.spec.ts` has this one happen for real.
        AUDIT_ACTIONS.passwordChanged,
      ]) {
        await recordAccountEvent(tx, { action, accountId, actorAccountId: null });
      }
    });
    const members = `hoas/${String(hoaId)}/members`;
    await testApp.send('GET', members, { cookie: sam });
    await testApp.send('GET', `${members}/${await placeOf(pedro)}`, { cookie: sam });
    await post(`members/${await placeOf(pedro)}/remove`, maria.cookie);
    await post(`members/${await placeOf(pedro)}/erase`, maria.cookie);
    await testApp.send('PUT', 'hoa-contact', {
      cookie: maria.cookie,
      body: {
        phone: '0917 555 0100',
        email: '',
        place: '',
        weekdays: null,
        saturday: null,
        sunday: null,
      },
    });

    const { items, total } = await trail();

    const byMaria = { actorName: 'Maria Lim', actorIsSupport: false };
    const bySam = { actorName: 'Sam Navarro', actorIsSupport: true };
    // Pedro's details were erased in the end, so none of the entries names him.
    const former = { personName: 'Former resident', personErased: true, lotName: 'Lot 12' };
    expect(items).toMatchObject([
      { action: 'contact_details_changed', ...byMaria, personName: null, lotName: null },
      { action: 'details_erased', ...byMaria, ...former },
      { action: 'member_removed', ...byMaria, ...former, role: 'hoa_member' },
      { action: 'support_member_viewed', ...bySam, ...former },
      { action: 'support_members_viewed', ...bySam, personName: null },
      { action: 'password_changed', personName: 'Liza Tan' },
      { action: 'sign_in_code_turned_off', personName: 'Liza Tan' },
      { action: 'sign_in_code_locked', personName: 'Liza Tan' },
      { action: 'sign_in_code_set_up', personName: 'Liza Tan' },
      { action: 'password_reset', personName: 'Ben Santos' },
      { action: 'account_locked_out', actorName: null, personName: 'Ben Santos' },
      { action: 'invite_accepted', actorName: 'Rico Santos', role: 'security', lotName: null },
      { action: 'invite_sent', ...byMaria, invitedEmail: guard, role: 'security' },
      { action: 'residency_changed', ...byMaria, ...former, residency: 'tenant' },
      { action: 'member_rejected', ...byMaria, personName: 'Tess Garcia', lotName: 'Lot 12' },
      { action: 'member_approved', ...byMaria, personName: 'Ben Santos', lotName: 'Lot 12' },
    ]);
    expect(total).toBe(16);
    // A new action must be added to this test and to the page's wording.
    expect(new Set(items.map(({ action }) => action))).toEqual(
      new Set(Object.values(AUDIT_ACTIONS)),
    );
    expect(JSON.stringify(items)).not.toMatch(/pedro/i);
  });

  it('does not show the email of an invite once that person is erased', async () => {
    const guard = 'rico.santos@hoa-hub.test';
    await post('invites', maria.cookie, { email: guard, role: 'security' });
    await post('invites/accept', undefined, {
      token: await tokenSentTo(guard, 'invite'),
      name: 'Rico Santos',
      password: 'another-made-up-one',
    });
    const [accepted] = (await trail()).items;
    expect(accepted).toMatchObject({ action: 'invite_accepted', personName: 'Rico Santos' });
    const staff = await testApp.send('GET', 'members?group=guards_and_admins', {
      cookie: maria.cookie,
    });
    const rico = listSchema
      .parse(staff.body)
      .items.find((person) => person['name'] === 'Rico Santos');
    await post(`members/${String(rico?.id)}/remove`, maria.cookie);
    await post(`members/${String(rico?.id)}/erase`, maria.cookie);

    const { items } = await trail();

    expect(items.at(-1)).toMatchObject({ action: 'invite_sent', invitedEmail: null });
    expect(JSON.stringify(items)).not.toMatch(/rico|erased\.invalid/i);
  });

  it('is split into pages', async () => {
    await testDatabase.across((tx) =>
      tx.insert(auditEntries).values(
        [1, 2, 3].map((targetId) => ({
          hoaId: greenfield.hoaId,
          action: AUDIT_ACTIONS.accountLockedOut,
          targetType: 'account',
          targetId,
        })),
      ),
    );

    const first = await trail(maria.cookie, '?pageSize=2');
    const second = await trail(maria.cookie, '?pageSize=2&page=2');

    expect(first.total).toBe(3);
    expect([...first.items, ...second.items].map(({ id }) => id)).toEqual([3, 2, 1]);
  });

  it("never shows another HOA's trail, even when asked for it", async () => {
    const liza = await signedInAs(testDatabase, testApp.auth, {
      name: 'Liza Tan',
      role: 'hoa_admin',
      hoaId: westwood.hoaId,
    });
    await post(`members/${await placeOf(pedro)}/remove`, maria.cookie);

    expect(await trail(liza.cookie)).toEqual({ items: [], total: 0 });
    const asked = await testApp.send('GET', `audit-trail?hoaId=${String(greenfield.hoaId)}`, {
      cookie: liza.cookie,
    });
    expect(asked.status).toBe(400);
  });

  it('is refused for a member, a guard and a Product Owner', async () => {
    const guard = await signedInAs(testDatabase, testApp.auth, {
      name: 'Rico Santos',
      role: 'security',
      hoaId: greenfield.hoaId,
    });
    const owner = await createAccount(testApp.auth, testDatabase.db, 'Sam Navarro', {
      productOwner: true,
    });

    for (const cookie of [
      pedro.cookie,
      guard.cookie,
      await signInCookie(testApp.auth, owner.email),
    ]) {
      expect((await testApp.send('GET', 'audit-trail', { cookie })).status).toBe(403);
    }
  });

  describe('once written', () => {
    beforeEach(async () => {
      await post(`members/${await placeOf(pedro)}/remove`, maria.cookie);
    });

    it('has no address through which an admin could change or delete it', async () => {
      const [entry] = (await trail()).items;

      for (const path of ['audit-trail', `audit-trail/${String(entry?.id)}`]) {
        for (const method of ['PATCH', 'DELETE'] as const) {
          expect((await testApp.send(method, path, { cookie: maria.cookie })).status).toBe(404);
        }
      }
      expect((await trail()).items).toEqual([entry]);
    });

    it('cannot be changed or deleted by the app itself: the database refuses', async () => {
      const refused = { cause: { message: 'Audit entries cannot be changed or deleted.' } };

      await expect(
        testDatabase.across((tx) => tx.update(auditEntries).set({ action: 'something_else' })),
      ).rejects.toMatchObject(refused);
      await expect(
        testDatabase.across((tx) => tx.delete(auditEntries).where(sql`true`)),
      ).rejects.toMatchObject(refused);
      expect((await trail()).total).toBe(1);
    });
  });
});
