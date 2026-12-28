import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { signInCookie } from '../../test/accounts.js';
import { createHoa, requestedBy, signedInAs, type TestHoa } from '../../test/hoas.js';
import { type Answer, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { auditEntries, memberships } from './auth.schema.js';

const testDatabase = openTestDatabase();

async function statusOf(id: number): Promise<string | undefined> {
  const [row] = await testDatabase.across((tx) =>
    tx.select({ status: memberships.status }).from(memberships).where(eq(memberships.id, id)),
  );
  return row?.status;
}

function trail() {
  return testDatabase.across((tx) => tx.select().from(auditEntries));
}

describe('requests to join an HOA', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let westwood: TestHoa;
  let admin: { accountId: number; email: string; cookie: string };

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    testApp.emails.sent.length = 0;
    testApp.emails.comeBack();
    testApp.logged.length = 0;
    greenfield = await createHoa(testDatabase, 'Greenfield Homes', ['Lot 12', 'Lot 14']);
    westwood = await createHoa(testDatabase, 'Westwood HOA', ['Lot 12']);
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

  function request(name: string, hoa = greenfield, more: { verified?: boolean } = {}) {
    return requestedBy(testDatabase, testApp.auth, {
      name,
      hoaId: hoa.hoaId,
      lotId: hoa.lotIds[0],
      ...more,
    });
  }

  function decide(
    id: number,
    decision: 'approve' | 'reject',
    cookie = admin.cookie,
  ): Promise<Answer> {
    return testApp.send('POST', `member-requests/${String(id)}/${decision}`, { cookie });
  }

  describe('someone who is waiting', () => {
    it('sees only their own request, and nothing of the HOA', async () => {
      const { email, requestId } = await request('Pedro Cruz');
      const cookie = await signInCookie(testApp.auth, email);

      expect(await testApp.send('GET', 'auth/me', { cookie })).toMatchObject({
        body: { membership: null },
      });
      expect(await testApp.send('GET', 'member-requests/own', { cookie })).toMatchObject({
        status: 200,
        body: {
          request: {
            hoaName: 'Greenfield Homes',
            lotName: 'Lot 12',
            residency: 'owner',
            status: 'pending',
          },
        },
      });
      for (const path of ['lots', 'invites', 'member-requests', 'members', 'join-link']) {
        expect((await testApp.send('GET', path, { cookie })).status).toBe(403);
      }
      expect((await decide(requestId, 'approve', cookie)).status).toBe(403);
      await expect(statusOf(requestId)).resolves.toBe('pending');
    });

    it('has no request to see once they are in, or if they never made one', async () => {
      expect(
        (await testApp.send('GET', 'member-requests/own', { cookie: admin.cookie })).body,
      ).toEqual({ request: null });
    });
  });

  describe('the list', () => {
    it("shows the HOA's own requests, the longest waiting first, with how full each lot is", async () => {
      await signedInAs(testDatabase, testApp.auth, {
        name: 'Juan Cruz',
        role: 'hoa_member',
        hoaId: greenfield.hoaId,
        lotId: greenfield.lotIds[0] ?? 0,
      });
      await request('Pedro Cruz');
      await requestedBy(testDatabase, testApp.auth, {
        name: 'Tess Garcia',
        hoaId: greenfield.hoaId,
        lotId: greenfield.lotIds[1],
        residency: 'tenant',
        requestedAt: new Date('2026-12-01T00:00:00Z'),
      });
      await request('Ana Westwood', westwood);

      const answer = await testApp.send('GET', 'member-requests', { cookie: admin.cookie });

      expect(answer.body).toMatchObject({
        total: 2,
        items: [
          {
            name: 'Tess Garcia',
            email: 'tess.garcia@hoa-hub.test',
            lotName: 'Lot 14',
            residency: 'tenant',
            lotMemberCount: 0,
            requestedAt: '2026-12-01T00:00:00.000Z',
            reminded: false,
          },
          // The one member already there, and not the requests themselves.
          { name: 'Pedro Cruz', lotName: 'Lot 12', residency: 'owner', lotMemberCount: 1 },
        ],
      });
    });

    it('leaves out a sign-up until its email is verified', async () => {
      const { requestId } = await request('Pedro Cruz', greenfield, { verified: false });

      expect((await testApp.send('GET', 'member-requests', { cookie: admin.cookie })).body).toEqual(
        { items: [], total: 0 },
      );
      expect((await decide(requestId, 'approve')).status).toBe(404);
      await expect(statusOf(requestId)).resolves.toBe('pending');
    });
  });

  it('approving gives access, tells the member, and is on the audit trail', async () => {
    const { accountId, email, requestId } = await request('Pedro Cruz');
    const cookie = await signInCookie(testApp.auth, email);

    expect(await decide(requestId, 'approve')).toMatchObject({
      status: 200,
      body: { emailSent: true },
    });

    expect(await testApp.send('GET', 'auth/me', { cookie })).toMatchObject({
      body: { membership: { hoaId: greenfield.hoaId, role: 'hoa_member' } },
    });
    expect(testApp.emails.sentTo(email)).toMatchObject([
      { subject: 'You are approved for Greenfield Homes' },
    ]);
    expect(await trail()).toMatchObject([
      {
        hoaId: greenfield.hoaId,
        actorAccountId: admin.accountId,
        action: 'member_approved',
        targetType: 'account',
        targetId: accountId,
      },
    ]);
    expect(testApp.logged.join('\n')).not.toContain(email);
  });

  it('rejecting gives no access, tells the person, and is on the audit trail', async () => {
    const { accountId, email, requestId } = await request('Pedro Cruz');
    const cookie = await signInCookie(testApp.auth, email);

    expect((await decide(requestId, 'reject')).status).toBe(200);

    expect(await testApp.send('GET', 'auth/me', { cookie })).toMatchObject({
      body: { membership: null },
    });
    expect(await testApp.send('GET', 'member-requests/own', { cookie })).toMatchObject({
      body: { request: { status: 'rejected' } },
    });
    expect(testApp.emails.sentTo(email)[0]?.text).toContain('was not approved');
    expect(await trail()).toMatchObject([{ action: 'member_rejected', targetId: accountId }]);
  });

  it('lets a second person join a lot that already has an owner', async () => {
    const first = await request('Pedro Cruz');
    const second = await request('Paula Cruz');

    await decide(first.requestId, 'approve');
    await decide(second.requestId, 'approve');

    const rows = await testDatabase.across((tx) =>
      tx.select().from(memberships).where(eq(memberships.role, 'hoa_member')),
    );
    expect(rows).toMatchObject([
      { status: 'active', lotId: greenfield.lotIds[0] },
      { status: 'active', lotId: greenfield.lotIds[0] },
    ]);
  });

  it('keeps the decision when the email about it cannot be sent, and says so', async () => {
    const { requestId } = await request('Pedro Cruz');
    testApp.emails.goDown();

    expect(await decide(requestId, 'approve')).toMatchObject({
      status: 200,
      body: { emailSent: false },
    });
    await expect(statusOf(requestId)).resolves.toBe('active');
  });

  it('applies only the first of two decisions made at the same moment', async () => {
    const other = await signedInAs(testDatabase, testApp.auth, {
      name: 'Liza Tan',
      role: 'hoa_admin',
      hoaId: greenfield.hoaId,
    });
    const { email, requestId } = await request('Pedro Cruz');

    const answers = await Promise.all([
      decide(requestId, 'approve'),
      decide(requestId, 'reject', other.cookie),
    ]);

    const refused = answers.find(({ status }) => status !== 200);
    expect(answers.map(({ status }) => status).toSorted((a, b) => a - b)).toEqual([200, 409]);
    expect(refused?.body).toMatchObject({ code: 'request_already_handled' });
    await expect(statusOf(requestId)).resolves.toBe(
      answers[0].status === 200 ? 'active' : 'rejected',
    );
    await expect(trail()).resolves.toHaveLength(1);
    expect(testApp.emails.sentTo(email)).toHaveLength(1);
  });

  it.each(['hoa_member', 'security'] as const)('refuses a decision by %s', async (role) => {
    const { cookie } = await signedInAs(testDatabase, testApp.auth, {
      name: 'Rico Santos',
      role,
      hoaId: greenfield.hoaId,
      ...(role === 'hoa_member' ? { lotId: greenfield.lotIds[1] ?? 0 } : {}),
    });
    const { requestId } = await request('Pedro Cruz');

    expect((await decide(requestId, 'approve', cookie)).status).toBe(403);
    expect((await decide(requestId, 'reject', cookie)).status).toBe(403);
    expect((await testApp.send('GET', 'member-requests', { cookie })).status).toBe(403);
    await expect(statusOf(requestId)).resolves.toBe('pending');
  });

  it('answers an admin of another HOA as if the request does not exist', async () => {
    const { requestId } = await request('Ana Westwood', westwood);

    const theirs = await decide(requestId, 'approve');

    expect(theirs).toMatchObject({ status: 404, body: { code: 'not_found' } });
    expect(theirs).toEqual(await decide(999_999, 'approve'));
    expect((await decide(requestId, 'reject')).status).toBe(404);
    await expect(statusOf(requestId)).resolves.toBe('pending');
    await expect(trail()).resolves.toEqual([]);
  });
});
