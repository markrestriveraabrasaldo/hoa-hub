import { randomUUID } from 'node:crypto';
import { asc } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createAccount, signInCookie } from '../../test/accounts.js';
import { formOf } from '../../test/forms.js';
import { createHoa, signedInAs, type TestHoa } from '../../test/hoas.js';
import { addCharge } from '../../test/payments.js';
import { type Answer, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { auditEntries } from '../auth/auth.schema.js';
import { duesSettings, payments, refunds, reversals } from './payments.schema.js';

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
const dayFromNow = (days: number): string =>
  new Date(Date.now() + days * DAY_MS).toISOString().slice(0, 10);
const REASON = 'Bank transfer was returned';

const idOf = ({ body }: Answer): number => z.object({ id: z.number() }).parse(body).id;
const fieldOf = ({ body }: Answer) =>
  z.object({ fields: z.array(z.object({ field: z.string() })) }).parse(body).fields[0]?.field;
const audited = () =>
  testDatabase.across((tx) =>
    tx
      .select({
        actor: auditEntries.actorAccountId,
        action: auditEntries.action,
        lotId: auditEntries.targetId,
        details: auditEntries.details,
      })
      .from(auditEntries)
      .orderBy(asc(auditEntries.id)),
  );

describe('the records of an HOA Admin', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let maria: Person;
  let ana: Person;
  let guard: Person;
  let liza: Person;
  let sam: Cookie;
  let lot4: number;
  let lot14: number;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    greenfield = await createHoa(testDatabase, 'Greenfield Homes', ['Lot 4', 'Lot 14']);
    const westwood = await createHoa(testDatabase, 'Westwood HOA', ['Lot 4']);
    [lot4, lot14] = [greenfield.lotIds[0] ?? 0, greenfield.lotIds[1] ?? 0];
    const { hoaId } = greenfield;
    const as = (person: Parameters<typeof signedInAs>[2]): Promise<Person> =>
      signedInAs(testDatabase, testApp.auth, person);
    maria = await as({ name: 'Maria Lim', role: 'hoa_admin', hoaId });
    ana = await as({ name: 'Ana Reyes', role: 'hoa_member', hoaId, lotId: lot4 });
    guard = await as({ name: 'Rico Santos', role: 'security', hoaId });
    liza = await as({ name: 'Liza Tan', role: 'hoa_admin', hoaId: westwood.hoaId });
    const owner = await createAccount(testApp.auth, testDatabase.db, 'Sam Navarro', {
      productOwner: true,
    });
    sam = { cookie: await signInCookie(testApp.auth, owner.email) };
    await testDatabase.across((tx) =>
      tx.insert(duesSettings).values({ hoaId, paymentDetails: 'Cash at the office' }),
    );
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  const get = (path: string, { cookie }: Cookie = maria) => testApp.send('GET', path, { cookie });
  const post = (path: string, { cookie }: Cookie, body?: object) =>
    testApp.send('POST', path, { cookie, ...(body === undefined ? {} : { body }) });

  const record = (lotId: number, more: object = {}, who: Cookie = maria) =>
    post(`lots/${String(lotId)}/recorded-payments`, who, {
      amount: '1500',
      paidOn: dayFromNow(-1),
      method: 'cash',
      referenceNumber: 'CASH',
      note: 'Paid at the office',
      submissionKey: randomUUID(),
      ...more,
    });
  const reverse = (what: 'payments' | 'refunds', id: number, who: Cookie = maria, body?: object) =>
    post(`${what}/${String(id)}/reverse`, who, body ?? { reason: REASON });
  const refund = (lotId: number, more: object = {}, who: Cookie = maria) =>
    post(`lots/${String(lotId)}/refunds`, who, {
      amount: '500',
      method: 'gcash',
      referenceNumber: 'GC-REFUND-1',
      submissionKey: randomUUID(),
      ...more,
    });
  const ask = (lotId: number, who: Cookie = ana) =>
    post(`lots/${String(lotId)}/refund-request`, who);

  const owe = (lotId: number, amount: number) =>
    testDatabase.across((tx) =>
      addCharge(tx, { hoaId: greenfield.hoaId, lotId }, { amount, dueOn: '2026-11-15' }),
    );
  const moneyOfLot = async (lotId: number) =>
    z
      .object({ balance: z.number(), credit: z.number(), refundRequested: z.boolean() })
      .parse((await get(`lots/${String(lotId)}/bills`)).body);

  describe('a payment recorded by an admin', () => {
    it('is approved at once and pays the oldest bill', async () => {
      await owe(lot4, 150_000);

      const id = idOf(await record(lot4));

      expect(await moneyOfLot(lot4)).toMatchObject({ balance: 0, credit: 0 });
      const [saved] = await testDatabase.across((tx) => tx.select().from(payments));
      expect(saved).toMatchObject({
        id,
        status: 'approved',
        referenceNumber: 'CASH',
        note: 'Paid at the office',
        submittedByAccountId: maria.accountId,
        reviewedByAccountId: maria.accountId,
      });
      expect(await audited()).toEqual([
        {
          actor: maria.accountId,
          action: 'payment_recorded',
          lotId: lot4,
          details: { paymentId: id, amount: 150_000, currency: 'PHP' },
        },
      ]);
      expect((await get(`lots/${String(lot4)}/payments`, ana)).body).toMatchObject({
        total: 1,
        items: [{ id, status: 'approved' }],
      });
    });

    it('is saved once for a double tap', async () => {
      const submissionKey = randomUUID();
      const answers = await Promise.all([
        record(lot4, { submissionKey }),
        record(lot4, { submissionKey }),
      ]);

      expect(answers.map(({ status }) => status)).toEqual([201, 201]);
      expect(new Set(answers.map(idOf)).size).toBe(1);
      expect((await record(lot14, { submissionKey })).status).toBe(404);
    });

    it('needs a real date, a reference number, and a note for cash', async () => {
      await record(lot4, { referenceNumber: 'GC-1' });
      const refusals = [
        [{ referenceNumber: '' }, 'referenceNumber'],
        [{ referenceNumber: 'cash', note: '' }, 'note'],
        [{ referenceNumber: 'gc 1' }, 'referenceNumber'],
        [{ paidOn: dayFromNow(2) }, 'paidOn'],
        [{ amount: '0' }, 'amount'],
      ] as const;
      for (const [more, field] of refusals) {
        const refused = await record(lot4, more);
        expect(refused.status).toBe(400);
        expect(fieldOf(refused)).toBe(field);
      }
    });
  });

  describe('reversing a payment', () => {
    it('makes its bill unpaid again and keeps both entries', async () => {
      await owe(lot4, 150_000);
      const id = idOf(await record(lot4));

      expect((await reverse('payments', id)).status).toBe(204);

      expect(await moneyOfLot(lot4)).toMatchObject({ balance: 150_000, credit: 0 });
      expect((await get(`payments/${String(id)}`, ana)).body).toMatchObject({
        status: 'approved',
        reversalReason: REASON,
      });
      expect((await audited()).at(-1)).toEqual({
        actor: maria.accountId,
        action: 'payment_reversed',
        lotId: lot4,
        details: { paymentId: id, amount: 150_000, currency: 'PHP', reason: REASON },
      });
    });

    it('lets other credit of the lot pay the bill', async () => {
      await owe(lot4, 150_000);
      const first = idOf(await record(lot4));
      await record(lot4);

      await reverse('payments', first);

      expect(await moneyOfLot(lot4)).toMatchObject({ balance: 0, credit: 0 });
    });

    it('needs a reason, and happens once', async () => {
      const id = idOf(await record(lot4));
      for (const body of [{}, { reason: '  ' }]) {
        const refused = await reverse('payments', id, maria, body);
        expect(refused.status).toBe(400);
        expect(fieldOf(refused)).toBe('reason');
      }

      const answers = await Promise.all([reverse('payments', id), reverse('payments', id)]);

      expect(answers.map(({ status }) => status)).toEqual(expect.arrayContaining([204, 409]));
      expect(await testDatabase.across((tx) => tx.$count(reversals))).toBe(1);
    });

    it('is only for an approved payment, which nobody can edit or cancel', async () => {
      const claim = {
        amount: '1500',
        paidOn: dayFromNow(-1),
        method: 'gcash',
        referenceNumber: 'GC-5',
      };
      const waiting = idOf(
        await testApp.send('POST', `lots/${String(lot4)}/payments`, {
          cookie: ana.cookie,
          body: formOf({ ...claim, submissionKey: randomUUID() }),
        }),
      );
      const refused = await reverse('payments', waiting);
      expect(refused.status).toBe(409);
      expect(refused.body).toMatchObject({ code: 'payment_not_approved' });

      const approved = idOf(await record(lot4));
      const path = `payments/${String(approved)}`;
      const edit = { cookie: ana.cookie, body: formOf({ ...claim, version: '1' }) };
      expect((await testApp.send('PATCH', path, edit)).status).toBe(409);
      expect((await post(`${path}/cancel`, ana)).status).toBe(409);
      expect((await testApp.send('DELETE', path, { cookie: maria.cookie })).status).toBe(404);
    });
  });

  describe('a payment on the wrong lot', () => {
    it('is reversed and recorded for the right one, with the same number', async () => {
      await owe(lot4, 150_000);
      await owe(lot14, 150_000);
      const wrong = idOf(await record(lot4, { referenceNumber: 'GC-7781', note: '' }));

      const tooEarly = await record(lot14, { referenceNumber: '', replacesPaymentId: wrong });
      expect(tooEarly.status).toBe(409);
      expect(tooEarly.body).toMatchObject({ code: 'cannot_replace' });
      await reverse('payments', wrong);
      const more = await record(lot14, {
        amount: '9000',
        referenceNumber: '',
        replacesPaymentId: wrong,
      });
      expect(more.status).toBe(400);
      expect(fieldOf(more)).toBe('amount');
      const right = idOf(await record(lot14, { referenceNumber: '', replacesPaymentId: wrong }));

      expect(await moneyOfLot(lot4)).toMatchObject({ balance: 150_000 });
      expect(await moneyOfLot(lot14)).toMatchObject({ balance: 0 });
      const saved = await testDatabase.across((tx) =>
        tx.select().from(payments).orderBy(asc(payments.id)),
      );
      expect(saved.at(-1)).toMatchObject({
        id: right,
        referenceNumber: 'GC-7781',
        replacesPaymentId: wrong,
      });
      expect((await record(lot14, { replacesPaymentId: wrong })).status).toBe(409);
    });
  });

  describe('refunds', () => {
    it('are asked for by a member, and wait for an admin', async () => {
      expect((await ask(lot4)).body).toMatchObject({ code: 'no_credit' });
      await record(lot4, { amount: '500' });

      expect((await ask(lot4)).status).toBe(204);
      expect((await ask(lot4)).status).toBe(204);

      expect((await get('refund-requests')).body).toMatchObject({
        total: 1,
        items: [{ lot: { id: lot4, name: 'Lot 4' }, credit: 50_000, currency: 'PHP' }],
      });
      expect((await get('bills/own', ana)).body).toMatchObject({ refundRequested: true });
      expect((await get('refund-requests', liza)).body).toEqual({ total: 0, items: [] });
    });

    it('are asked for by a payment that wants the extra money back', async () => {
      await owe(lot4, 150_000);
      const id = idOf(
        await testApp.send('POST', `lots/${String(lot4)}/payments`, {
          cookie: ana.cookie,
          body: formOf({
            amount: '2000',
            paidOn: dayFromNow(-1),
            method: 'gcash',
            referenceNumber: 'GC-6',
            extraMoney: 'refund',
            submissionKey: randomUUID(),
          }),
        }),
      );
      expect(await moneyOfLot(lot4)).toMatchObject({ refundRequested: false });

      await post(`payments/${String(id)}/approve`, maria, { version: 1, amountReceived: '2000' });

      expect(await moneyOfLot(lot4)).toMatchObject({ credit: 50_000, refundRequested: true });
    });

    it('stop waiting when a bill has used the credit', async () => {
      await record(lot4, { amount: '500' });
      await ask(lot4);

      await post('charges', maria, {
        lotId: lot4,
        description: 'Road repair',
        amount: '500',
        dueOn: dayFromNow(10),
      });
      await record(lot4, { amount: '100' });

      expect(await moneyOfLot(lot4)).toMatchObject({ credit: 10_000, refundRequested: false });
    });

    it('are recorded with a reference number and take the credit', async () => {
      await record(lot4, { amount: '500' });
      await ask(lot4);

      const id = idOf(await refund(lot4));

      expect(await moneyOfLot(lot4)).toMatchObject({ credit: 0, refundRequested: false });
      const history = await get(`lots/${String(lot4)}/refunds`, ana);
      expect(history.body).toMatchObject({
        total: 1,
        items: [{ id, amount: 50_000, method: 'gcash', reversalReason: null }],
      });
      expect((await audited()).at(-1)).toMatchObject({
        action: 'refund_recorded',
        details: { refundId: id, amount: 50_000, currency: 'PHP' },
      });
    });

    it('cannot be more than the credit, also when two come at once', async () => {
      await record(lot4, { amount: '500' });

      const tooMuch = await refund(lot4, { amount: '800' });
      expect(tooMuch.status).toBe(400);
      expect(fieldOf(tooMuch)).toBe('amount');
      const answers = await Promise.all([refund(lot4), refund(lot4)]);

      expect(answers.map(({ status }) => status)).toEqual(expect.arrayContaining([201, 400]));
      expect(await testDatabase.across((tx) => tx.$count(refunds))).toBe(1);
    });

    it('are recorded once for a double tap', async () => {
      await record(lot4, { amount: '1500' });
      const submissionKey = randomUUID();

      const answers = await Promise.all([
        refund(lot4, { submissionKey }),
        refund(lot4, { submissionKey }),
      ]);

      expect(new Set(answers.map(idOf)).size).toBe(1);
      expect(await moneyOfLot(lot4)).toMatchObject({ credit: 100_000 });
    });

    it('need a reference number', async () => {
      await record(lot4, { amount: '500' });
      for (const referenceNumber of ['', ' ', undefined]) {
        const refused = await refund(lot4, { referenceNumber });
        expect(refused.status).toBe(400);
        expect(fieldOf(refused)).toBe('referenceNumber');
      }
    });

    it('can be reversed, once, and the credit comes back', async () => {
      await record(lot4, { amount: '500' });
      const id = idOf(await refund(lot4));

      expect((await reverse('refunds', id)).status).toBe(204);
      expect((await reverse('refunds', id)).status).toBe(409);

      expect(await moneyOfLot(lot4)).toMatchObject({ credit: 50_000 });
      expect((await audited()).at(-1)).toMatchObject({
        action: 'refund_reversed',
        details: { refundId: id, amount: 50_000, currency: 'PHP', reason: REASON },
      });
    });
  });

  it('are only for the admins of the HOA', async () => {
    const paymentId = idOf(await record(lot4, { amount: '1000' }));
    const refundId = idOf(await refund(lot4));
    const everything = (who: Cookie) => [
      record(lot4, {}, who),
      reverse('payments', paymentId, who),
      reverse('refunds', refundId, who),
      refund(lot4, {}, who),
    ];

    for (const who of [ana, guard, sam]) {
      for (const refused of await Promise.all([...everything(who), get('refund-requests', who)])) {
        expect(refused.status).toBe(403);
      }
    }
    for (const refused of await Promise.all([
      ...everything(liza),
      get(`lots/${String(lot4)}/payments`, liza),
      get(`lots/${String(lot4)}/refunds`, liza),
      // For a member, another lot does not exist.
      get(`lots/${String(lot14)}/refunds`, ana),
      ask(lot14),
    ])) {
      expect(refused.status).toBe(404);
    }
    for (const who of [guard, sam]) {
      expect((await get(`lots/${String(lot4)}/refunds`, who)).status).toBe(403);
      expect((await ask(lot4, who)).status).toBe(403);
    }
    expect(await testDatabase.across((tx) => tx.$count(reversals))).toBe(0);
  });
});
