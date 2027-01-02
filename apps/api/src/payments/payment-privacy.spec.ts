import { randomUUID } from 'node:crypto';
import { asc, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createAccount, signInCookie } from '../../test/accounts.js';
import { formOf } from '../../test/forms.js';
import { createHoa, requestedBy, signedInAs, type TestHoa } from '../../test/hoas.js';
import { addApprovedPayment, addRefund } from '../../test/payments.js';
import { receiptPng } from '../../test/receipts.js';
import { type Answer, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { auditEntries, memberships } from '../auth/auth.schema.js';
import { duesSettings, payments } from './payments.schema.js';

interface Person {
  readonly accountId: number;
  readonly email: string;
  readonly cookie: string;
}
interface Cookie {
  readonly cookie: string;
}

const testDatabase = openTestDatabase();
const DAY_MS = 24 * 60 * 60 * 1000;
const daysAgo = (days: number): Date => new Date(Date.now() - days * DAY_MS);
const REFERENCE = 'GC-7781 2234';

const idOf = ({ body }: Answer): number => z.object({ id: z.number() }).parse(body).id;
const urlOf = ({ body }: Answer): string => z.object({ url: z.string() }).parse(body).url;

const trail = () =>
  testDatabase.across((tx) =>
    tx
      .select({
        hoaId: auditEntries.hoaId,
        actor: auditEntries.actorAccountId,
        action: auditEntries.action,
        targetId: auditEntries.targetId,
        details: auditEntries.details,
      })
      .from(auditEntries)
      .orderBy(asc(auditEntries.id)),
  );

/** The manual-payment spec, "Receipt and payment privacy". */
describe('who sees payments and receipts', () => {
  let testApp: TestApp;
  let photo: Uint8Array;
  let greenfield: TestHoa;
  let westwood: TestHoa;
  let lot5: number;
  let maria: Person;
  let ana: Person;
  let ben: Person;
  let guard: Person;
  let liza: Person;
  let sam: Person;
  /** Ana's payment for Lot 5, with a photo. It waits for review. */
  let paymentId: number;

  beforeAll(async () => {
    testApp = await startTestApp();
    photo = await receiptPng({
      amount: '1 500 00',
      reference: '7781 2234 9056',
      date: '11 08 2026',
    });
  });

  beforeEach(async () => {
    await testDatabase.reset();
    testApp.files.files.clear();
    greenfield = await createHoa(testDatabase, 'Greenfield Homes', ['Lot 5', 'Lot 6']);
    westwood = await createHoa(testDatabase, 'Westwood HOA', ['Lot 5']);
    lot5 = greenfield.lotIds[0] ?? 0;
    const { hoaId } = greenfield;
    const as = (person: Parameters<typeof signedInAs>[2]): Promise<Person> =>
      signedInAs(testDatabase, testApp.auth, person);
    maria = await as({ name: 'Maria Lim', role: 'hoa_admin', hoaId });
    ana = await as({ name: 'Ana Reyes', role: 'hoa_member', hoaId, lotId: lot5 });
    ben = await as({
      name: 'Ben Torres',
      role: 'hoa_member',
      hoaId,
      lotId: greenfield.lotIds[1] ?? 0,
    });
    guard = await as({ name: 'Rico Santos', role: 'security', hoaId });
    liza = await as({ name: 'Liza Tan', role: 'hoa_admin', hoaId: westwood.hoaId });
    const owner = await createAccount(testApp.auth, testDatabase.db, 'Sam Navarro', {
      productOwner: true,
    });
    sam = { ...owner, cookie: await signInCookie(testApp.auth, owner.email) };
    await testDatabase.across((tx) =>
      tx.insert(duesSettings).values({ hoaId, paymentDetails: 'GCash of the HOA' }),
    );
    const claim = {
      submissionKey: randomUUID(),
      amount: '1500',
      paidOn: daysAgo(1).toISOString().slice(0, 10),
      method: 'gcash',
      referenceNumber: REFERENCE,
    };
    paymentId = idOf(
      await testApp.send('POST', `lots/${String(lot5)}/payments`, {
        cookie: ana.cookie,
        body: formOf(claim, { content: photo }),
      }),
    );
  });

  afterAll(async () => {
    vi.useRealTimers();
    await testApp.close();
    await testDatabase.close();
  });

  const get = (path: string, who?: Cookie) =>
    testApp.send('GET', path, who === undefined ? {} : { cookie: who.cookie });
  const post = (path: string, { cookie }: Cookie, body?: object) =>
    testApp.send('POST', path, { cookie, ...(body === undefined ? {} : { body }) });
  const receiptOf = (who?: Cookie) => get(`payments/${String(paymentId)}/receipt`, who);
  const support = (rest = '', who: Cookie = sam, { hoaId } = greenfield) =>
    get(`hoas/${String(hoaId)}/payments${rest}`, who);
  const supportReceipt = (who?: Cookie, hoa?: TestHoa) =>
    support(`/${String(paymentId)}/receipt`, who, hoa);
  const lotHistory = (who: Cookie) => get(`lots/${String(lot5)}/payments`, who);

  describe('a receipt', () => {
    it('opens for a member of the lot, until the payment is approved', async () => {
      expect(testApp.files.open(urlOf(await receiptOf(ana)))).toEqual(photo);
      expect((await get(`payments/${String(paymentId)}`, ana)).body).toMatchObject({
        receiptType: 'photo',
      });

      await post(`payments/${String(paymentId)}/approve`, maria, {
        version: 1,
        amountReceived: '1500',
      });

      expect((await receiptOf(ana)).status).toBe(404);
      expect((await get(`payments/${String(paymentId)}`, ana)).body).toMatchObject({
        hasReceipt: false,
        receiptType: null,
      });
    });

    it('does not exist for a neighbour', async () => {
      const refused = await receiptOf(ben);

      expect(refused.status).toBe(404);
      expect(refused.body).toEqual((await get('payments/999999/receipt', ben)).body);
      expect((await get(`payments/${String(paymentId)}`, ben)).status).toBe(404);
    });

    it('is refused for guards, other admins and someone who is signed out', async () => {
      expect((await receiptOf(guard)).status).toBe(403);
      expect((await receiptOf()).status).toBe(401);
      expect((await get(`payment-reviews/${String(paymentId)}/receipt`, liza)).status).toBe(404);
      expect((await get(`payment-reviews/${String(paymentId)}/receipt`)).status).toBe(401);
    });

    it('has a link that works for a minute', async () => {
      const url = urlOf(await receiptOf(ana));
      try {
        vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 61_000 });
        expect(testApp.files.open(url)).toBeUndefined();
      } finally {
        vi.useRealTimers();
      }
    });
  });

  it('refuses guards every page about payments', async () => {
    for (const path of [
      'payment-page',
      'payment-reviews',
      'refund-requests',
      `payments/${String(paymentId)}`,
      `lots/${String(lot5)}/payments`,
      `lots/${String(lot5)}/refunds`,
      `hoas/${String(greenfield.hoaId)}/payments`,
    ]) {
      expect((await get(path, guard)).status).toBe(403);
    }
  });

  it('shows a new owner only what was paid since they were approved', async () => {
    // Asked to join ten days ago. The people before them paid while they waited.
    const { requestId, email } = await requestedBy(testDatabase, testApp.auth, {
      name: 'Nora Diaz',
      hoaId: greenfield.hoaId,
      lotId: lot5,
      requestedAt: daysAgo(10),
    });
    const before = { hoaId: greenfield.hoaId, lotId: lot5, accountId: maria.accountId };
    const earlier = await testDatabase.across((tx) =>
      addApprovedPayment(tx, before, 150_000, { createdAt: daysAgo(5) }),
    );
    await testDatabase.across((tx) => addRefund(tx, before, 10_000));
    expect((await post(`member-requests/${String(requestId)}/approve`, maria)).status).toBe(200);
    const nora = { cookie: await signInCookie(testApp.auth, email) };

    expect((await lotHistory(nora)).body).toEqual({ total: 0, items: [] });
    expect((await get(`lots/${String(lot5)}/refunds`, nora)).body).toEqual({ total: 0, items: [] });
    expect((await get(`payments/${String(earlier)}`, nora)).status).toBe(404);
    expect((await receiptOf(nora)).status).toBe(404);
    // The lot's bills and balance are theirs to see.
    expect((await get('bills/own', nora)).status).toBe(200);

    await testDatabase.across((tx) => addApprovedPayment(tx, before, 20_000));
    expect((await lotHistory(nora)).body).toMatchObject({ total: 1 });
  });

  describe('the support view', () => {
    it('lists the payments of one HOA and opens a receipt, and records both', async () => {
      const list = await support();

      expect(list.body).toMatchObject({
        total: 1,
        items: [
          { id: paymentId, lot: { name: 'Lot 5' }, submittedBy: 'Ana Reyes', hasReceipt: true },
        ],
      });
      expect(testApp.files.open(urlOf(await supportReceipt()))).toEqual(photo);
      const seen = { hoaId: greenfield.hoaId, actor: sam.accountId };
      expect(await trail()).toEqual([
        {
          ...seen,
          action: 'support_payments_viewed',
          targetId: greenfield.hoaId,
          details: { page: 1 },
        },
        { ...seen, action: 'support_receipt_viewed', targetId: lot5, details: { paymentId } },
      ]);
    });

    it('shows nothing of another HOA, and no HOA that does not exist', async () => {
      expect((await support('', sam, westwood)).body).toEqual({ total: 0, items: [] });
      expect((await supportReceipt(sam, westwood)).status).toBe(404);
      expect((await get('hoas/999999/payments', sam)).status).toBe(404);
    });

    it('is only for Product Owners, and lets them change nothing', async () => {
      for (const who of [maria, ana, guard]) {
        expect((await support('', who)).status).toBe(403);
        expect((await supportReceipt(who)).status).toBe(403);
      }
      const id = String(paymentId);
      for (const refused of [
        await post(`payments/${id}/approve`, sam, { version: 1, amountReceived: '1500' }),
        await post(`payments/${id}/reject`, sam, { version: 1, reason: 'No' }),
        await post(`payments/${id}/reverse`, sam, { reason: 'No' }),
        await post(`payments/${id}/cancel`, sam),
      ]) {
        expect(refused.status).toBe(403);
      }
      const rows = await testDatabase.across((tx) => tx.select().from(payments));
      expect(rows).toMatchObject([{ status: 'pending', version: 1 }]);
    });
  });

  it('keeps the payments of an erased person, without their name', async () => {
    const [place] = await testDatabase.across((tx) =>
      tx
        .select({ id: memberships.id })
        .from(memberships)
        .where(eq(memberships.accountId, ana.accountId)),
    );
    const person = `members/${String(place?.id)}`;
    expect((await post(`${person}/remove`, maria)).status).toBe(204);
    expect((await post(`${person}/erase`, maria)).status).toBe(204);

    const review = await get(`payment-reviews/${String(paymentId)}`, maria);
    const seenBySupport = await support();

    expect(review.body).toMatchObject({ submittedBy: null, referenceNumber: REFERENCE });
    expect(seenBySupport.body).toMatchObject({ total: 1, items: [{ submittedBy: null }] });
    expect(JSON.stringify([review.body, seenBySupport.body])).not.toContain('Ana');
  });
});
