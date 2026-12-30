import { randomUUID } from 'node:crypto';
import { asc, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createAccount, signInCookie } from '../../test/accounts.js';
import { formOf } from '../../test/forms.js';
import { createHoa, signedInAs, type TestHoa } from '../../test/hoas.js';
import { addApprovedPayment, addCharge } from '../../test/payments.js';
import { receiptPng } from '../../test/receipts.js';
import { type Answer, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { accounts, auditEntries, memberships } from '../auth/auth.schema.js';
import { duesSettings, paymentEmails, payments } from './payments.schema.js';

interface Person {
  readonly accountId: number;
  readonly email: string;
  readonly cookie: string;
}

const testDatabase = openTestDatabase();
const HOUR_MS = 60 * 60 * 1000;
const yesterday = new Date(Date.now() - 24 * HOUR_MS).toISOString().slice(0, 10);
const REFERENCE = 'GC-7781-2234';
const FILE_NAME = 'anas-gcash-receipt.png';

const idOf = ({ body }: Answer): number => z.object({ id: z.number() }).parse(body).id;
const waitingEmails = () => testDatabase.across((tx) => tx.$count(paymentEmails));

/** What the app writes and sends about money: emails, the report, the audit trail and the log. */
describe('the trail that payments leave', () => {
  let testApp: TestApp;
  let photo: Uint8Array;
  let greenfield: TestHoa;
  let westwood: TestHoa;
  let lot4: number;
  let maria: Person;
  let ana: Person;
  let leo: Person;
  let ben: Person;
  let guard: Person;
  let liza: Person;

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
    testApp.files.comeBack();
    testApp.files.files.clear();
    testApp.emails.comeBack();
    greenfield = await createHoa(testDatabase, 'Greenfield Homes', ['Lot 4', 'Lot 6']);
    westwood = await createHoa(testDatabase, 'Westwood HOA', ['Lot 1']);
    lot4 = greenfield.lotIds[0] ?? 0;
    const { hoaId } = greenfield;
    const as = (person: Parameters<typeof signedInAs>[2]): Promise<Person> =>
      signedInAs(testDatabase, testApp.auth, person);
    maria = await as({ name: 'Maria Lim', role: 'hoa_admin', hoaId });
    ana = await as({ name: 'Ana Reyes', role: 'hoa_member', hoaId, lotId: lot4 });
    leo = await as({ name: 'Leo Reyes', role: 'hoa_member', hoaId, lotId: lot4 });
    ben = await as({
      name: 'Ben Torres',
      role: 'hoa_member',
      hoaId,
      lotId: greenfield.lotIds[1] ?? 0,
    });
    guard = await as({ name: 'Rico Santos', role: 'security', hoaId });
    liza = await as({ name: 'Liza Tan', role: 'hoa_admin', hoaId: westwood.hoaId });
    await testDatabase.across((tx) =>
      tx.insert(duesSettings).values({ hoaId, paymentDetails: 'GCash of the HOA' }),
    );
    testApp.emails.sent.length = 0;
    testApp.logged.length = 0;
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  const post = async (path: string, body?: object, { cookie } = maria): Promise<Answer> => {
    const answer = await testApp.send('POST', path, {
      cookie,
      ...(body === undefined ? {} : { body }),
    });
    expect(answer.status).toBeLessThan(300);
    return answer;
  };
  const submit = async (referenceNumber = REFERENCE): Promise<number> => {
    const claim = {
      submissionKey: randomUUID(),
      amount: '1500',
      paidOn: yesterday,
      method: 'gcash',
      referenceNumber,
    };
    const body = formOf(claim, { content: photo, name: FILE_NAME });
    return idOf(await post(`lots/${String(lot4)}/payments`, body, ana));
  };
  const approve = (id: number, amountReceived = '1500') =>
    post(`payments/${String(id)}/approve`, { version: 1, amountReceived });
  const reject = (id: number) =>
    post(`payments/${String(id)}/reject`, { version: 1, reason: 'No matching transfer' });
  const reverse = (what: 'payments' | 'refunds', id: number) =>
    post(`${what}/${String(id)}/reverse`, { reason: 'Bank transfer was returned' });
  const refund = async (amount = '500') =>
    idOf(
      await post(`lots/${String(lot4)}/refunds`, {
        amount,
        method: 'gcash',
        referenceNumber: 'GC-REFUND-55',
        submissionKey: randomUUID(),
      }),
    );
  /** The one email this did, after checking that both members of the lot and nobody else got it. */
  const emailAbout = async (work: () => Promise<unknown>) => {
    testApp.emails.sent.length = 0;
    await work();
    expect(testApp.emails.sent.map(({ to }) => to).toSorted()).toEqual(
      [ana.email, leo.email].toSorted(),
    );
    const [email] = testApp.emails.sent;
    expect(email?.text).toContain('http://localhost:5173/bills/payments');
    expect(email?.text).not.toMatch(/7781|GC-|receipt|files\.hoa-hub/);
    return `${email?.subject ?? ''}\n${email?.text ?? ''}`;
  };

  describe('an email', () => {
    it('tells the members of the lot about each decision', async () => {
      const first = await submit();
      const approved = await emailAbout(() => approve(first));
      expect(approved).toContain('A payment for Lot 4 was approved');
      expect(approved).toContain('PHP 1,500.00');

      const second = await submit('GC-2');
      const adjusted = await emailAbout(() => approve(second, '1000'));
      expect(adjusted).toContain('Sent in: PHP 1,500.00\nReceived: PHP 1,000.00');

      const third = await submit('GC-3');
      const rejected = await emailAbout(() => reject(third));
      expect(rejected).toContain('A payment for Lot 4 was rejected');
      expect(rejected).toContain('Reason: No matching transfer');

      const reversed = await emailAbout(() => reverse('payments', first));
      expect(reversed).toContain('A payment for Lot 4 was reversed');
      expect(reversed).toContain('Reason: Bank transfer was returned');

      let refundId = 0;
      const refunded = await emailAbout(async () => {
        refundId = await refund();
      });
      expect(refunded).toContain('sent back PHP 500.00');

      expect(await emailAbout(() => reverse('refunds', refundId))).toContain(
        'A refund to Lot 4 was reversed',
      );
      expect(await waitingEmails()).toBe(0);
    });

    it('has the same news in the app, new until they look, without the reason', async () => {
      const first = await submit();
      await approve(first);
      const second = await submit('GC-2');
      await approve(second, '1000');
      const third = await submit('GC-3');
      await reject(third);
      await reverse('payments', first);
      await reverse('refunds', await refund());

      const own = await testApp.send('GET', 'notifications', { cookie: ana.cookie });
      const money = { isNew: true, currency: 'PHP' };
      expect(own.body).toMatchObject({
        total: 6,
        items: [
          { ...money, kind: 'refund_reversed', amount: 50_000 },
          { ...money, kind: 'refund_recorded', amount: 50_000 },
          { ...money, kind: 'payment_reversed', paymentId: first, amount: 150_000 },
          { ...money, kind: 'payment_rejected', paymentId: third, amount: 150_000 },
          {
            ...money,
            kind: 'payment_approved',
            paymentId: second,
            amount: 100_000,
            claimed: 150_000,
          },
          {
            ...money,
            kind: 'payment_approved',
            paymentId: first,
            amount: 150_000,
            claimed: 150_000,
          },
        ],
      });
      expect(JSON.stringify(own.body)).not.toMatch(/No matching transfer|Bank transfer|GC-/);
      const others = await testApp.send('GET', 'notifications', { cookie: ben.cookie });
      expect(others.body).toMatchObject({ total: 0 });
      const housemate = await testApp.send('GET', 'notifications/new-count', {
        cookie: leo.cookie,
      });
      expect(housemate.body).toEqual({ count: 6 });
    });

    it('is sent later when the email service is down, and the decision stands', async () => {
      const id = await submit();
      testApp.emails.goDown();
      await approve(id);

      expect(testApp.emails.sent).toEqual([]);
      const [row] = await testDatabase.across((tx) => tx.select().from(payments));
      expect(row).toMatchObject({ status: 'approved' });

      // Still down an hour later, then back. The second run at the same moment finds nothing.
      await testApp.retryPaymentEmails(new Date(Date.now() + HOUR_MS));
      expect(await waitingEmails()).toBe(2);
      testApp.emails.comeBack();
      const later = new Date(Date.now() + 2 * HOUR_MS);
      await Promise.all([testApp.retryPaymentEmails(later), testApp.retryPaymentEmails(later)]);

      expect(testApp.emails.sent.map(({ to }) => to).toSorted()).toEqual(
        [ana.email, leo.email].toSorted(),
      );
      expect(await waitingEmails()).toBe(0);
    });

    it('is not sent to someone who left in the meantime, nor days later', async () => {
      testApp.emails.goDown();
      await approve(await submit());
      testApp.emails.comeBack();
      await testDatabase.across((tx) =>
        tx
          .update(memberships)
          .set({ status: 'removed' })
          .where(eq(memberships.accountId, leo.accountId)),
      );
      await testApp.retryPaymentEmails(new Date(Date.now() + HOUR_MS));
      expect(testApp.emails.sent.map(({ to }) => to)).toEqual([ana.email]);

      testApp.emails.goDown();
      await approve(await submit('GC-2'));
      testApp.emails.comeBack();
      testApp.emails.sent.length = 0;
      await testApp.retryPaymentEmails(new Date(Date.now() + 4 * 24 * HOUR_MS));
      expect(testApp.emails.sent).toEqual([]);
      expect(await waitingEmails()).toBe(0);
    });
  });

  const report = ({ cookie }: Person) => testApp.download('payment-report', cookie);

  describe('the report', () => {
    it("has the HOA's payments and the balance of each lot, and nothing of another HOA", async () => {
      const { hoaId } = greenfield;
      await testDatabase.across(async (tx) => {
        await addCharge(tx, { hoaId, lotId: lot4 }, { amount: 330_005, dueOn: '2026-11-15' });
        await addApprovedPayment(
          tx,
          { hoaId: westwood.hoaId, lotId: westwood.lotIds[0] ?? 0, accountId: liza.accountId },
          77_700,
        );
      });
      const id = await submit('=HYPERLINK("x")');
      await approve(id, '1000');
      await submit('GC-2');
      await reverse('payments', id);

      const { status, headers, text } = await report(maria);

      expect(status).toBe(200);
      expect(headers.get('content-type')).toContain('text/csv');
      expect(headers.get('content-disposition')).toContain('attachment');
      expect(text.replace('\uFEFF', '').split('\r\n')).toEqual([
        'Date paid,Lot,Amount sent in (PHP),Amount received (PHP),Method,Reference number,Status,Reviewed by',
        `${yesterday},Lot 4,1500.00,1000.00,GCash,"'=HYPERLINK(""x"")",Reversed,Maria Lim`,
        `${yesterday},Lot 4,1500.00,,GCash,GC-2,Waiting for review,`,
        '',
        'Lot,Balance (PHP),Credit (PHP)',
        'Lot 4,3300.05,0.00',
        'Lot 6,0.00,0.00',
        '',
      ]);
    });

    it('does not name someone whose details were erased', async () => {
      await approve(await submit());
      await testDatabase.across((tx) =>
        tx
          .update(accounts)
          .set({ erasedAt: new Date(), name: 'Former resident' })
          .where(eq(accounts.id, maria.accountId)),
      );
      const { hoaId } = greenfield;
      const other = await signedInAs(testDatabase, testApp.auth, {
        name: 'Tess Garcia',
        role: 'hoa_admin',
        hoaId,
      });

      const { text } = await report(other);

      expect(text).toContain('Approved,Former resident');
      expect(text).not.toContain('Maria');
    });

    it('is only for the admins of an HOA', async () => {
      const owner = await createAccount(testApp.auth, testDatabase.db, 'Sam Navarro', {
        productOwner: true,
      });
      const sam = { ...owner, cookie: await signInCookie(testApp.auth, owner.email) };
      for (const who of [ana, guard, sam]) {
        expect((await report(who)).status).toBe(403);
      }
      expect((await report({ ...ana, cookie: '' })).status).toBe(401);
    });
  });

  const change = async (method: 'PATCH' | 'PUT', path: string, body: object) => {
    expect((await testApp.send(method, path, { cookie: maria.cookie, body })).status).toBeLessThan(
      300,
    );
  };

  /** Everything that touches money, once. */
  async function everyMoneyAction(): Promise<void> {
    await change('PATCH', 'dues-settings', {
      monthlyAmount: '1500',
      partialPaymentsAllowed: false,
    });
    await change('PATCH', 'dues-settings', { partialPaymentsAllowed: true });
    await change('PUT', `lots/${String(lot4)}/monthly-amounts`, {
      monthlyAmount: '1800',
      startsOn: `${String(new Date().getUTCFullYear() + 1)}-03`,
    });
    await post('charges', {
      lotId: lot4,
      description: 'Road repair',
      amount: '400',
      dueOn: yesterday,
    });
    const paid = await submit();
    await approve(paid, '1400');
    await reject(await submit('GC-2'));
    await post(`lots/${String(lot4)}/recorded-payments`, {
      amount: '900',
      paidOn: yesterday,
      method: 'cash',
      referenceNumber: 'CASH',
      note: 'Paid at the office',
      submissionKey: randomUUID(),
    });
    const refundId = await refund();
    await reverse('refunds', refundId);
    await reverse('payments', paid);
  }

  it('records every money action in the audit trail, for good', async () => {
    await everyMoneyAction();
    const entries = () =>
      testDatabase.across((tx) => tx.select().from(auditEntries).orderBy(asc(auditEntries.id)));

    const recorded = await entries();

    expect(recorded.map(({ action }) => action)).toEqual([
      'dues_amount_changed',
      'partial_payments_changed',
      'partial_payments_changed',
      'lot_amount_set',
      'charge_added',
      'payment_approved',
      'payment_rejected',
      'payment_recorded',
      'refund_recorded',
      'refund_reversed',
      'payment_reversed',
    ]);
    expect(new Set(recorded.map(({ actorAccountId }) => actorAccountId))).toEqual(
      new Set([maria.accountId]),
    );
    expect(recorded.find(({ action }) => action === 'payment_approved')).toMatchObject({
      targetId: lot4,
      details: { claimed: 150_000, received: 140_000 },
    });

    const refused = { cause: { message: 'Audit entries cannot be changed or deleted.' } };
    await expect(
      testDatabase.across((tx) => tx.update(auditEntries).set({ details: {} })),
    ).rejects.toMatchObject(refused);
    await expect(testDatabase.across((tx) => tx.delete(auditEntries))).rejects.toMatchObject(
      refused,
    );
    expect(await entries()).toEqual(recorded);
  });

  it('writes no reference number, file name or email address to the log', async () => {
    await everyMoneyAction();
    // And when things go wrong, which is when most is logged.
    const id = await submit('GC-3');
    testApp.emails.goDown();
    await approve(id);
    await testApp.retryPaymentEmails(new Date(Date.now() + HOUR_MS));
    testApp.files.goDown();
    await testApp.cleanUpReceipts(new Date(Date.now() + HOUR_MS));
    const body = formOf(
      {
        submissionKey: randomUUID(),
        amount: '1500',
        paidOn: yesterday,
        method: 'gcash',
        referenceNumber: 'GC-4',
      },
      { content: photo, name: FILE_NAME },
    );
    await testApp.send('POST', `lots/${String(lot4)}/payments`, { cookie: ana.cookie, body });
    await testApp.send('GET', `payments/${String(id)}`, { cookie: ben.cookie });

    const log = testApp.logged.join('\n');
    expect(log).toContain('payment_email_not_sent');
    expect(log).toContain('receipt_not_deleted');
    expect(log).toContain('receipt_not_saved');
    for (const secret of [
      'GC-',
      '7781',
      'gcash-receipt',
      '@',
      'Reyes',
      'Paid at the office',
      'Road repair',
    ]) {
      expect(log).not.toContain(secret);
    }
  });
});
