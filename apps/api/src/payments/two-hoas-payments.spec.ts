import { randomUUID } from 'node:crypto';
import { asc, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { formOf, type FormFields } from '../../test/forms.js';
import { addRefund } from '../../test/payments.js';
import { receiptPng } from '../../test/receipts.js';
import { TEST_AUTH_SECRET, TRUSTED_COOKIE } from '../../test/accounts.js';
import { type Answer, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { auditEntries, lots } from '../auth/auth.schema.js';
import { SEED_PASSWORD, TWO_SEED_HOAS } from '../seed/seed-data.js';
import { seedDatabase } from '../seed/seed-database.js';
import {
  allocations,
  charges,
  duesSettings,
  lotDuesOverrides,
  paymentEmails,
  payments,
  receipts,
  refundRequests,
  refunds,
  reversals,
} from './payments.schema.js';

const testDatabase = openTestDatabase();
const NOT_AN_ID = 999_999;
const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
const MANILA_AHEAD_MS = 8 * 60 * 60 * 1000;
/** The first morning of next month in Manila, when the monthly bills are made. */
const nextFirst = (): Date => {
  // Counted from the month it is in Manila. For the last 8 hours of a month by the clock of
  // the server it is already the next month there, and the seed has made that month's bills.
  const manila = new Date(Date.now() + MANILA_AHEAD_MS);
  return new Date(Date.UTC(manila.getUTCFullYear(), manila.getUTCMonth() + 1, 1, 1));
};

const idOf = ({ body }: Answer): number => z.object({ id: z.number() }).parse(body).id;
const moneySchema = z.object({ balance: z.number(), credit: z.number() });

async function lotNamed(name: string): Promise<{ id: number; hoaId: number }> {
  const [lot] = await testDatabase.across((tx) =>
    tx.select({ id: lots.id, hoaId: lots.hoaId }).from(lots).where(eq(lots.name, name)),
  );
  return lot ?? { id: 0, hoaId: 0 };
}

/** Every row about the money of one HOA, always in the same order. */
function moneyIn(hoaId: number): Promise<unknown[]> {
  return testDatabase.across(async (tx) => {
    const tables = [
      duesSettings,
      lotDuesOverrides,
      charges,
      payments,
      allocations,
      receipts,
      refunds,
      refundRequests,
      reversals,
      paymentEmails,
      auditEntries,
    ];
    const rows: unknown[] = [];
    for (const table of tables) {
      rows.push(await tx.select().from(table).where(eq(table.hoaId, hoaId)).orderBy(asc(table.id)));
    }
    return rows;
  });
}

const recorded = (more: object = {}) => ({
  amount: '100',
  paidOn: yesterday,
  method: 'cash',
  referenceNumber: 'CASH',
  note: 'Paid at the office',
  submissionKey: randomUUID(),
  ...more,
});
const refundOf = (amount: string) => ({
  amount,
  method: 'gcash',
  referenceNumber: 'GC-REFUND',
  submissionKey: randomUUID(),
});

/** The integration check of add-manual-payment (task 6.1): the two seeded HOAs, side by side. */
describe('the payments of two HOAs side by side', () => {
  let testApp: TestApp;
  let photo: Uint8Array;
  let juansLot: number;
  let anasLot: number;
  let greenfieldId: number;
  let wcVillageId: number;
  let wcLot: number;
  let maria: string;
  let juan: string;

  beforeAll(async () => {
    testApp = await startTestApp();
    photo = await receiptPng({
      amount: '5 000 00',
      reference: '7781 2234 9056',
      date: '11 08 2026',
    });
  });

  beforeEach(async () => {
    await testDatabase.reset();
    await seedDatabase(testDatabase.db, testApp.files, {
      hoas: TWO_SEED_HOAS,
      authSecret: TEST_AUTH_SECRET,
    });
    // The plans under the seeded maps, so that only receipts are counted.
    testApp.files.files.clear();
    ({ id: juansLot, hoaId: greenfieldId } = await lotNamed('Phase 2, Lot 14'));
    ({ id: anasLot } = await lotNamed('Phase 3, Lot 22'));
    ({ id: wcLot, hoaId: wcVillageId } = await lotNamed('Lot 9'));
    maria = await signedIn('maria.lim@hoa-hub.test');
    juan = await signedIn('juan.cruz@hoa-hub.test');
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  const get = (path: string, cookie?: string): Promise<Answer> =>
    testApp.send('GET', path, cookie === undefined ? {} : { cookie });
  const post = (path: string, cookie: string, body?: object): Promise<Answer> =>
    testApp.send('POST', path, { cookie, ...(body === undefined ? {} : { body }) });

  /** The cookie of a seeded person, signed in the way the PWA does it. */
  async function signedIn(email: string): Promise<string> {
    const answer = await post('auth/sign-in', '', { email, password: SEED_PASSWORD });
    expect(answer.status).toBe(204);
    // A browser that the seeded admins trust.
    return `${answer.cookie}; ${TRUSTED_COOKIE}`;
  }

  const claim = (fields: FormFields, withPhoto = false): FormData =>
    formOf(
      {
        submissionKey: randomUUID(),
        amount: '1500',
        paidOn: yesterday,
        method: 'gcash',
        ...fields,
      },
      withPhoto ? { content: photo } : undefined,
    );
  const editOf = (): FormData => {
    const body = claim({ referenceNumber: 'GC-7', version: '1' });
    body.delete('submissionKey');
    return body;
  };
  const moneyOfJuan = async () => moneySchema.parse((await get('bills/own', juan)).body);

  it('takes a lot from its bills to a refund and a reversal, and the other HOA stays as it was', async () => {
    // Two of three bills are paid, and the job makes the next one, in both HOAs.
    expect(await moneyOfJuan()).toEqual({ balance: 150_000, credit: 0 });
    const billsOfWc = () =>
      testDatabase.across((tx) => tx.$count(charges, eq(charges.hoaId, wcVillageId)));
    const billedBefore = await billsOfWc();
    await testApp.runBilling(nextFirst());
    expect(await moneyOfJuan()).toEqual({ balance: 300_000, credit: 0 });
    expect(await billsOfWc()).toBeGreaterThan(billedBefore);
    const wcVillage = await moneyIn(wcVillageId);

    // Pays by reference number. The admin finds less than was typed.
    const send = `lots/${String(juansLot)}/payments`;
    const short = idOf(await post(send, juan, claim({ referenceNumber: 'GC-SHORT' })));
    const approve = (id: number, body: object) =>
      post(`payments/${String(id)}/approve`, maria, { version: 1, ...body });
    expect((await approve(short, { amountReceived: '1000' })).status).toBe(204);
    expect(await moneyOfJuan()).toEqual({ balance: 200_000, credit: 0 });

    // Pays too much by photo. The admin types the number, and the photo goes.
    const byPhoto = idOf(await post(send, juan, claim({ amount: '5000' }, true)));
    expect((await get(`payment-reviews/${String(byPhoto)}/receipt`, maria)).status).toBe(200);
    expect((await approve(byPhoto, { amountReceived: '5000' })).status).toBe(400);
    const typed = { amountReceived: '5000', referenceNumber: 'GC-PHOTO' };
    expect((await approve(byPhoto, typed)).status).toBe(204);
    await testApp.cleanUpReceipts(new Date(Date.now() + 1000));
    expect(testApp.files.files.size).toBe(0);
    expect(await moneyOfJuan()).toEqual({ balance: 0, credit: 300_000 });

    // The payment that waited from before is rejected, and changes nothing.
    const [waiting] = z
      .object({ items: z.array(z.object({ id: z.number() })) })
      .parse((await get('payment-reviews', maria)).body).items;
    const rejection = { version: 1, reason: 'No matching transfer' };
    expect((await post(`payments/${String(waiting?.id)}/reject`, maria, rejection)).status).toBe(
      204,
    );
    expect(await moneyOfJuan()).toEqual({ balance: 0, credit: 300_000 });

    // Gets the credit back.
    const lot = `lots/${String(juansLot)}`;
    expect((await post(`${lot}/refund-request`, juan)).status).toBe(204);
    expect((await get('refund-requests', maria)).body).toMatchObject({
      total: 1,
      items: [{ lot: { id: juansLot }, credit: 300_000 }],
    });
    expect((await post(`${lot}/refunds`, maria, refundOf('3000.01'))).status).toBe(400);
    expect((await post(`${lot}/refunds`, maria, refundOf('3000'))).status).toBe(201);
    expect((await get('refund-requests', maria)).body).toEqual({ total: 0, items: [] });
    expect(await moneyOfJuan()).toEqual({ balance: 0, credit: 0 });

    // The first payment bounces, so what it paid is owed again.
    const reason = { reason: 'Bank transfer was returned' };
    expect((await post(`payments/${String(short)}/reverse`, maria, reason)).status).toBe(204);
    expect(await moneyOfJuan()).toEqual({ balance: 100_000, credit: 0 });

    const history = await get(`${lot}/payments`, juan);
    expect(history.body).toMatchObject({
      total: 5,
      items: [
        { id: byPhoto, status: 'approved', amountReceived: 500_000, reversalReason: null },
        { id: short, status: 'approved', reversalReason: 'Bank transfer was returned' },
        { id: waiting?.id, status: 'rejected' },
        { status: 'approved' },
        { status: 'approved' },
      ],
    });
    expect(await moneyIn(wcVillageId)).toEqual(wcVillage);
  });

  describe('someone who tries to reach what is not theirs', () => {
    type Send = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
    type Attempt = readonly [Send, (id: number) => string, (() => object)?];

    const onPayment: readonly Attempt[] = [
      ['GET', (id) => `payment-reviews/${String(id)}`],
      ['GET', (id) => `payment-reviews/${String(id)}/receipt`],
      [
        'POST',
        (id) => `payments/${String(id)}/approve`,
        () => ({ version: 1, amountReceived: '800', referenceNumber: 'GC-9' }),
      ],
      ['POST', (id) => `payments/${String(id)}/reject`, () => ({ version: 1, reason: 'No' })],
      ['POST', (id) => `payments/${String(id)}/reverse`, () => ({ reason: 'No' })],
    ];
    const onRefund: readonly Attempt[] = [
      ['POST', (id) => `refunds/${String(id)}/reverse`, () => ({ reason: 'No' })],
    ];
    const onLot: readonly Attempt[] = [
      ['GET', (id) => `lots/${String(id)}/bills`],
      ['GET', (id) => `lots/${String(id)}/payments`],
      ['GET', (id) => `lots/${String(id)}/refunds`],
      ['GET', (id) => `lots/${String(id)}/monthly-amounts`],
      [
        'PUT',
        (id) => `lots/${String(id)}/monthly-amounts`,
        () => ({
          monthlyAmount: '1',
          startsOn: `${String(new Date().getUTCFullYear() + 1)}-06`,
        }),
      ],
      ['DELETE', (id) => `lots/${String(id)}/monthly-amounts`],
      ['POST', (id) => `lots/${String(id)}/recorded-payments`, () => recorded()],
      ['POST', (id) => `lots/${String(id)}/refunds`, () => refundOf('1')],
    ];
    const onPaymentAsMember: readonly Attempt[] = [
      ['GET', (id) => `payments/${String(id)}`],
      ['GET', (id) => `payments/${String(id)}/receipt`],
      ['POST', (id) => `payments/${String(id)}/cancel`],
      ['PATCH', (id) => `payments/${String(id)}`, () => editOf()],
    ];
    const onLotAsMember: readonly Attempt[] = [
      ['GET', (id) => `lots/${String(id)}/bills`],
      ['GET', (id) => `lots/${String(id)}/payments`],
      ['GET', (id) => `lots/${String(id)}/refunds`],
      ['POST', (id) => `lots/${String(id)}/payments`, () => claim({ referenceNumber: 'GC-8' })],
      ['POST', (id) => `lots/${String(id)}/refund-request`],
    ];
    const attempt = ([method, path, body]: Attempt, id: number, cookie: string) =>
      testApp.send(method, path(id), {
        cookie,
        ...(body === undefined ? {} : { body: body() }),
      });
    /** Answered as if it does not exist, in the very same words. */
    const doesNotExist = async (attempts: readonly Attempt[], id: number, cookie: string) => {
      for (const one of attempts) {
        const what = `${one[0]} ${one[1](id)}`;
        const refused = await attempt(one, id, cookie);
        expect({ what, status: refused.status }).toEqual({ what, status: 404 });
        expect(refused.body).toEqual((await attempt(one, NOT_AN_ID, cookie)).body);
      }
    };

    let wcPayment: number;
    let wcRefund: number;

    beforeEach(async () => {
      // A payment with a photo and a refund, so there is something of each to reach.
      const lopez = await signedIn('maria.lopez@hoa-hub.test');
      const body = claim({ amount: '800' }, true);
      wcPayment = idOf(await post(`lots/${String(wcLot)}/payments`, lopez, body));
      wcRefund = await testDatabase.across(async (tx) => {
        const [paid] = await tx.select().from(payments).where(eq(payments.id, wcPayment));
        const accountId = paid?.submittedByAccountId ?? 0;
        return addRefund(tx, { hoaId: wcVillageId, lotId: wcLot, accountId }, 100);
      });
    });

    it('is told by the other HOA that nothing exists, whoever they are', async () => {
      const wcVillage = await moneyIn(wcVillageId);

      await doesNotExist(onPayment, wcPayment, maria);
      await doesNotExist(onRefund, wcRefund, maria);
      await doesNotExist(onLot, wcLot, maria);
      await doesNotExist(onPaymentAsMember, wcPayment, juan);
      await doesNotExist(onLotAsMember, wcLot, juan);
      const charge = { description: 'Not yours', amount: '1', dueOn: yesterday };
      expect((await post('charges', maria, { lotId: wcLot, ...charge })).status).toBe(404);

      expect(await moneyIn(wcVillageId)).toEqual(wcVillage);
    });

    it('is told the same about another lot of their own HOA', async () => {
      const greenfield = await moneyIn(greenfieldId);
      const [anas] = await testDatabase.across((tx) =>
        tx
          .select({ id: payments.id })
          .from(payments)
          .where(eq(payments.lotId, anasLot))
          .orderBy(asc(payments.id)),
      );

      await doesNotExist(onPaymentAsMember, anas?.id ?? 0, juan);
      await doesNotExist(onLotAsMember, anasLot, juan);

      expect(await moneyIn(greenfieldId)).toEqual(greenfield);
    });

    it('sees nothing of the other HOA in any list or in the report', async () => {
      const liza = await signedIn('liza.tan@hoa-hub.test');
      const theirs = /"Lot \d|WC Village|Lopez|Ana Cruz|Liza|Aquino/;
      const lists = [
        'payment-reviews',
        'refund-requests',
        'lot-balances',
        'dues-settings',
        'audit-trail',
      ];
      for (const path of lists) {
        const answers = [
          await get(path, maria),
          await get(`${path}?hoaId=${String(wcVillageId)}`, maria),
        ];
        for (const { body } of answers) {
          expect(`${path} ${JSON.stringify(body)}`).not.toMatch(theirs);
        }
      }
      // The pattern does find them where they belong.
      expect(JSON.stringify((await get('payment-reviews', liza)).body)).toMatch(theirs);

      const [ours, other] = [
        await testApp.download('payment-report', maria),
        await testApp.download('payment-report', liza),
      ];
      expect(ours.text).toContain('"Phase 2, Lot 14"');
      expect(ours.text).not.toMatch(/(?:^|,)Lot \d/m);
      expect(other.text).toMatch(/(?:^|,)Lot \d/m);
      expect(other.text).not.toContain('Phase');
    });

    it('is refused as a guard, and sent to sign in when signed out', async () => {
      const guard = await signedIn('rico.santos@hoa-hub.test');
      const [own] = await testDatabase.across((tx) =>
        tx.select({ id: payments.id }).from(payments).where(eq(payments.lotId, juansLot)),
      );
      const paymentId = own?.id ?? 0;
      const everything = [
        ...[...onPayment, ...onPaymentAsMember].map((one) => [one, paymentId] as const),
        ...[...onLot, ...onLotAsMember].map((one) => [one, juansLot] as const),
      ];
      for (const [one, id] of everything) {
        const what = `${one[0]} ${one[1](id)}`;
        const statuses = [
          (await attempt(one, id, guard)).status,
          (await attempt(one, id, '')).status,
        ];
        expect({ what, statuses }).toEqual({ what, statuses: [403, 401] });
      }
    });
  });
});
