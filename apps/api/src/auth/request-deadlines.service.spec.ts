import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { signInCookie } from '../../test/accounts.js';
import { createHoa, requestedBy, signedInAs, type TestHoa } from '../../test/hoas.js';
import { startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { memberships } from './auth.schema.js';

const testDatabase = openTestDatabase();
const SIGNED_UP = new Date('2026-12-01T08:00:00Z');
const ADMINS = ['maria.lim@hoa-hub.test', 'liza.tan@hoa-hub.test'];

async function statuses(): Promise<string[]> {
  const rows = await testDatabase.across((tx) =>
    tx.select().from(memberships).orderBy(memberships.id),
  );
  return rows.filter(({ role }) => role === 'hoa_member').map(({ status }) => status);
}

describe('a request that is left waiting', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    testApp.emails.sent.length = 0;
    testApp.emails.comeBack();
    greenfield = await createHoa(testDatabase, 'Greenfield Homes', ['Lot 12']);
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  async function admins(hoa = greenfield, names = ['Maria Lim', 'Liza Tan']): Promise<void> {
    for (const name of names) {
      await signedInAs(testDatabase, testApp.auth, { name, role: 'hoa_admin', hoaId: hoa.hoaId });
    }
  }

  function request(name: string, more: { hoa?: TestHoa; verified?: boolean; at?: Date } = {}) {
    const { hoa = greenfield, verified = true, at = SIGNED_UP } = more;
    return requestedBy(testDatabase, testApp.auth, {
      name,
      hoaId: hoa.hoaId,
      lotId: hoa.lotIds[0],
      requestedAt: at,
      verified,
    });
  }

  /** Runs the hourly job as if this much time had passed since the sign-up. */
  async function runAfter(days: number, hours = 0): Promise<void> {
    vi.useFakeTimers({
      toFake: ['Date'],
      now: SIGNED_UP.getTime() + (days * 24 + hours) * 60 * 60 * 1000,
    });
    try {
      const job = testApp.hourlyJobs.get('join-request-deadlines');
      expect(job).toBeDefined();
      await job?.();
    } finally {
      vi.useRealTimers();
    }
  }

  it('gets every admin of that HOA one reminder, 3 days on', async () => {
    await admins();
    const westwood = await createHoa(testDatabase, 'Westwood HOA', ['Lot 1']);
    await admins(westwood, ['Ana Westwood']);
    const { email } = await request('Pedro Cruz');
    await request('Paula Cruz');

    await runAfter(2, 23);
    expect(testApp.emails.sent).toEqual([]);

    await runAfter(3);
    await runAfter(3, 1);
    await runAfter(10);

    expect(testApp.emails.sent.map(({ to }) => to).toSorted()).toEqual(ADMINS.toSorted());
    const [reminder] = testApp.emails.sent;
    expect(reminder?.text).toContain('2 requests to join Greenfield Homes');
    expect(reminder?.text).not.toContain('Pedro');
    expect(reminder?.text).not.toContain(email);
    await expect(statuses()).resolves.toEqual(['pending', 'pending']);
  });

  it('shows as reminded in the list', async () => {
    await admins();
    await request('Pedro Cruz');
    await runAfter(3);

    const cookie = await signInCookie(testApp.auth, ADMINS[0] ?? '');
    expect(await testApp.send('GET', 'member-requests', { cookie })).toMatchObject({
      body: { items: [{ name: 'Pedro Cruz', reminded: true }] },
    });
  });

  it('sends one reminder when the job runs twice at the same moment', async () => {
    await admins(greenfield, ['Maria Lim']);
    await request('Pedro Cruz');
    const job = testApp.hourlyJobs.get('join-request-deadlines');

    // Signed up long enough ago to remind by today's clock, and not to expire.
    await testDatabase.across((tx) =>
      tx.update(memberships).set({ createdAt: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000) }),
    );
    await Promise.all([job?.(), job?.()]);

    expect(testApp.emails.sent).toHaveLength(1);
  });

  it('is tried again when no reminder could be sent, or there was no admin to send it to', async () => {
    await request('Pedro Cruz');
    await runAfter(3);
    await admins();
    testApp.emails.goDown();
    await runAfter(3, 1);
    testApp.emails.comeBack();
    expect(testApp.emails.sent).toEqual([]);

    await runAfter(3, 2);

    expect(testApp.emails.sent).toHaveLength(2);
  });

  it('is not mentioned before its email is verified', async () => {
    await admins();
    await request('Pedro Cruz', { verified: false });

    await runAfter(4);

    expect(testApp.emails.sent).toEqual([]);
  });

  it('expires 30 days on, and can no longer be approved', async () => {
    await admins();
    const { email, requestId } = await request('Pedro Cruz');
    await request('Paula Cruz', { at: new Date('2026-12-10T08:00:00Z') });

    await runAfter(29, 23);
    await expect(statuses()).resolves.toEqual(['pending', 'pending']);

    await runAfter(30);
    await expect(statuses()).resolves.toEqual(['expired', 'pending']);

    const adminCookie = await signInCookie(testApp.auth, ADMINS[0] ?? '');
    expect(
      await testApp.send('POST', `member-requests/${String(requestId)}/approve`, {
        cookie: adminCookie,
      }),
    ).toMatchObject({ status: 409, body: { code: 'request_already_handled' } });
    const cookie = await signInCookie(testApp.auth, email);
    expect(await testApp.send('GET', 'member-requests/own', { cookie })).toMatchObject({
      body: { request: { status: 'expired' } },
    });
  });
});
