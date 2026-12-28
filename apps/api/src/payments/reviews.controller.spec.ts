import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createAccount, signInCookie } from '../../test/accounts.js';
import { formOf, type FormFields } from '../../test/forms.js';
import { createHoa, signedInAs, type TestHoa } from '../../test/hoas.js';
import { addCharge } from '../../test/payments.js';
import { capturedAgain, receiptPng } from '../../test/receipts.js';
import { type Answer, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { accounts, auditEntries } from '../auth/auth.schema.js';
import { duesSettings, payments, receipts } from './payments.schema.js';

interface Person {
  readonly accountId: number;
  readonly email: string;
  readonly cookie: string;
}

const testDatabase = openTestDatabase();
const DAY_MS = 24 * 60 * 60 * 1000;
const RECEIPT = { amount: '1 500 00', reference: '7781 2234 9056', date: '11 08 2026' };
const yesterday = new Date(Date.now() - DAY_MS).toISOString().slice(0, 10);

const idOf = ({ body }: Answer): number => z.object({ id: z.number() }).parse(body).id;
const fieldOf = ({ body }: Answer) =>
  z.object({ fields: z.array(z.object({ field: z.string() })) }).parse(body).fields[0]?.field;
const rowOf = async (id: number) =>
  (await testDatabase.across((tx) => tx.select().from(payments).where(eq(payments.id, id))))[0];
const audited = () =>
  testDatabase.across((tx) =>
    tx
      .select({
        actor: auditEntries.actorAccountId,
        action: auditEntries.action,
        lotId: auditEntries.targetId,
        details: auditEntries.details,
      })
      .from(auditEntries),
  );

describe('reviewing payments', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let maria: Person;
  let paolo: Person;
  let ana: Person;
  let ben: Person;
  let guard: Person;
  let liza: Person;
  let lot5: number;
  let lot6: number;
  let photo: Buffer;

  beforeAll(async () => {
    testApp = await startTestApp();
    photo = await receiptPng(RECEIPT);
  });

  beforeEach(async () => {
    await testDatabase.reset();
    testApp.files.comeBack();
    testApp.files.files.clear();
    greenfield = await createHoa(testDatabase, 'Greenfield Homes', ['Lot 5', 'Lot 6']);
    const westwood = await createHoa(testDatabase, 'Westwood HOA', ['Lot 5']);
    [lot5, lot6] = [greenfield.lotIds[0] ?? 0, greenfield.lotIds[1] ?? 0];
    const { hoaId } = greenfield;
    const as = (person: Parameters<typeof signedInAs>[2]): Promise<Person> =>
      signedInAs(testDatabase, testApp.auth, person);
    maria = await as({ name: 'Maria Lim', role: 'hoa_admin', hoaId });
    paolo = await as({ name: 'Paolo Ramos', role: 'hoa_admin', hoaId });
    ana = await as({ name: 'Ana Reyes', role: 'hoa_member', hoaId, lotId: lot5 });
    ben = await as({ name: 'Ben Cruz', role: 'hoa_member', hoaId, lotId: lot6 });
    guard = await as({ name: 'Rico Santos', role: 'security', hoaId });
    liza = await as({ name: 'Liza Tan', role: 'hoa_admin', hoaId: westwood.hoaId });
    await testDatabase.across((tx) =>
      tx.insert(duesSettings).values({ hoaId, paymentDetails: 'Cash at the office' }),
    );
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  const get = (path: string, { cookie }: { cookie: string }) =>
    testApp.send('GET', path, { cookie });

  /** Ana pays for Lot 5, unless told otherwise. Gives back the payment's id. */
  async function submitted(
    fields: FormFields = {},
    content?: Uint8Array,
    who: { cookie: string } = ana,
    lotId = lot5,
  ): Promise<number> {
    const claim = {
      submissionKey: randomUUID(),
      amount: '1500',
      paidOn: yesterday,
      method: 'gcash',
      referenceNumber: `GC-${randomUUID()}`,
      ...fields,
    };
    const body = formOf(claim, content === undefined ? undefined : { content });
    return idOf(
      await testApp.send('POST', `lots/${String(lotId)}/payments`, { cookie: who.cookie, body }),
    );
  }
  const withPhoto = (content: Uint8Array = photo, who?: { cookie: string }, lotId?: number) =>
    submitted({ referenceNumber: undefined }, content, who, lotId);

  const approve = (id: number, more: object = {}, who: { cookie: string } = maria) =>
    testApp.send('POST', `payments/${String(id)}/approve`, {
      cookie: who.cookie,
      body: { version: 1, amountReceived: '1500', ...more },
    });
  const reject = (id: number, more: object = {}, who: { cookie: string } = maria) =>
    testApp.send('POST', `payments/${String(id)}/reject`, {
      cookie: who.cookie,
      body: { version: 1, reason: 'No matching GCash transfer found', ...more },
    });
  const reviewOf = (id: number, who: { cookie: string } = maria) =>
    get(`payment-reviews/${String(id)}`, who);
  const receiptOf = (id: number, who: { cookie: string } = maria) =>
    get(`payment-reviews/${String(id)}/receipt`, who);

  const owe = (amount: number, dueOn: string) =>
    testDatabase.across((tx) =>
      addCharge(tx, { hoaId: greenfield.hoaId, lotId: lot5 }, { amount, dueOn }),
    );
  /** What each bill of Lot 5 has paid, latest due date first, and what is left. */
  const billsOfLot5 = async () =>
    z
      .object({
        balance: z.number(),
        credit: z.number(),
        items: z.array(z.object({ paid: z.number() }).transform(({ paid }) => paid)),
      })
      .parse((await get('bills/own?page=1&pageSize=50', ana)).body);

  describe('the queue', () => {
    it('has the payments that wait, the oldest first', async () => {
      const first = await submitted();
      const second = await submitted({ method: 'cash' }, undefined, ben, lot6);
      await approve(await submitted());

      const queue = await get('payment-reviews', maria);

      expect(queue.status).toBe(200);
      expect(queue.body).toMatchObject({
        total: 2,
        items: [
          { id: first, lot: { name: 'Lot 5' }, amountClaimed: 150_000, currency: 'PHP' },
          { id: second, lot: { name: 'Lot 6' }, method: 'cash' },
        ],
      });
      expect((await get('payment-reviews', liza)).body).toEqual({ total: 0, items: [] });
    });

    it('opens a payment with who sent it, what the lot owes and its receipt', async () => {
      await owe(150_000, '2026-11-15');
      const id = await withPhoto();

      expect((await reviewOf(id)).body).toMatchObject({
        id,
        status: 'pending',
        lot: { id: lot5, name: 'Lot 5' },
        submittedBy: 'Ana Reyes',
        balance: 150_000,
        receiptType: 'photo',
        possiblyReused: [],
        version: 1,
      });
      const { url } = z.object({ url: z.string() }).parse((await receiptOf(id)).body);
      expect(testApp.files.open(url)).toEqual(photo);
    });

    it('does not name someone whose details were erased', async () => {
      const id = await submitted();
      await testDatabase.across((tx) =>
        tx.update(accounts).set({ erasedAt: new Date() }).where(eq(accounts.id, ana.accountId)),
      );

      expect((await reviewOf(id)).body).toMatchObject({ submittedBy: null });
    });
  });

  describe('approving', () => {
    it('in full pays the oldest unpaid bill', async () => {
      await owe(150_000, '2026-11-15');
      await owe(150_000, '2026-12-15');
      const id = await submitted();

      expect((await approve(id)).status).toBe(204);

      expect(await billsOfLot5()).toEqual({ balance: 150_000, credit: 0, items: [0, 150_000] });
      expect(await rowOf(id)).toMatchObject({
        status: 'approved',
        amountReceived: 150_000,
        reviewedByAccountId: maria.accountId,
        version: 2,
      });
      expect(await audited()).toEqual([
        {
          actor: maria.accountId,
          action: 'payment_approved',
          lotId: lot5,
          details: { paymentId: id, claimed: 150_000, received: 150_000, currency: 'PHP' },
        },
      ]);
    });

    it('with less than was typed leaves the rest owed, also with partial payments off', async () => {
      await testDatabase.across((tx) =>
        tx.update(duesSettings).set({ partialPaymentsAllowed: false }),
      );
      await owe(150_000, '2026-11-15');
      const id = await submitted();

      expect((await approve(id, { amountReceived: '1000' })).status).toBe(204);

      expect(await billsOfLot5()).toEqual({ balance: 50_000, credit: 0, items: [100_000] });
      expect((await get(`payments/${String(id)}`, ana)).body).toMatchObject({
        amountClaimed: 150_000,
        amountReceived: 100_000,
      });
    });

    it('with more than is owed keeps the rest as credit', async () => {
      await owe(150_000, '2026-11-15');

      await approve(await submitted({ amount: '2000' }), { amountReceived: '2000' });

      expect(await billsOfLot5()).toEqual({ balance: 0, credit: 50_000, items: [150_000] });
    });

    it('needs a reference number when the member gave none', async () => {
      const id = await withPhoto();

      const without = await approve(id);
      expect(without.status).toBe(400);
      expect(fieldOf(without)).toBe('referenceNumber');
      const noNote = await approve(id, { referenceNumber: ' cash ' });
      expect(noNote.status).toBe(400);
      expect(fieldOf(noNote)).toBe('note');
      expect(await rowOf(id)).toMatchObject({ status: 'pending' });

      const cash = { referenceNumber: 'CASH', note: 'Paid at the office' };
      expect((await approve(id, cash)).status).toBe(204);
      expect(await rowOf(id)).toMatchObject(cash);
    });

    it('refuses a typed reference number that was already used', async () => {
      await submitted({ referenceNumber: 'GC-7781 2234' });
      const id = await withPhoto();

      const refused = await approve(id, { referenceNumber: 'gc 77812234' });

      expect(refused.status).toBe(400);
      expect(fieldOf(refused)).toBe('referenceNumber');
    });

    it('keeps the reference number the member typed', async () => {
      const id = await submitted({ referenceNumber: 'GC-1' });

      await approve(id, { referenceNumber: 'GC-2' });

      expect(await rowOf(id)).toMatchObject({ referenceNumber: 'GC-1' });
    });

    it('closes the receipt at once and deletes it, and the details stay', async () => {
      const id = await withPhoto();
      await approve(id, { referenceNumber: 'GC-9' });

      expect((await receiptOf(id)).status).toBe(404);
      testApp.files.goDown();
      await testApp.cleanUpReceipts(new Date());
      expect(testApp.files.files.size).toBe(1);
      expect(await rowOf(id)).toMatchObject({ status: 'approved' });
      testApp.files.comeBack();
      await testApp.cleanUpReceipts(new Date());

      expect(testApp.files.files.size).toBe(0);
      expect((await reviewOf(id)).body).toMatchObject({
        amountReceived: 150_000,
        referenceNumber: 'GC-9',
        submittedBy: 'Ana Reyes',
        receiptType: null,
      });
      const [kept] = await testDatabase.across((tx) => tx.select().from(receipts));
      expect(kept?.exactFingerprint).toHaveLength(64);
    });

    it('refuses a bad amount', async () => {
      const id = await submitted();
      for (const amountReceived of ['0', '-1', '1.005', '', undefined]) {
        expect((await approve(id, { amountReceived })).status).toBe(400);
      }
    });
  });

  describe('rejecting', () => {
    it('needs a reason, applies nothing and tells the member why', async () => {
      await owe(150_000, '2026-11-15');
      const id = await withPhoto();

      for (const reason of ['', '  ', undefined]) {
        const refused = await reject(id, { reason });
        expect(refused.status).toBe(400);
        expect(fieldOf(refused)).toBe('reason');
      }
      expect((await reject(id)).status).toBe(204);

      expect(await billsOfLot5()).toEqual({ balance: 150_000, credit: 0, items: [0] });
      expect((await get(`payments/${String(id)}`, ana)).body).toMatchObject({
        status: 'rejected',
        rejectionReason: 'No matching GCash transfer found',
      });
      expect((await audited()).map(({ action, details }) => ({ action, details }))).toEqual([
        {
          action: 'payment_rejected',
          details: {
            paymentId: id,
            claimed: 150_000,
            currency: 'PHP',
            reason: 'No matching GCash transfer found',
          },
        },
      ]);
    });

    it('deletes the photo 30 days later', async () => {
      const id = await withPhoto();
      await reject(id);

      await testApp.cleanUpReceipts(new Date(Date.now() + 29 * DAY_MS));
      expect((await receiptOf(id)).status).toBe(200);
      await testApp.cleanUpReceipts(new Date(Date.now() + 30 * DAY_MS + 1000));

      expect(testApp.files.files.size).toBe(0);
      expect((await receiptOf(id)).status).toBe(404);
    });
  });

  describe('only the first decision counts', () => {
    it('when two admins decide at the same moment', async () => {
      const id = await submitted();

      const answers = await Promise.all([approve(id), reject(id, {}, paolo)]);

      expect(answers.map(({ status }) => status)).toEqual(expect.arrayContaining([204, 409]));
      expect(answers.find(({ status }) => status === 409)?.body).toMatchObject({
        code: 'already_reviewed',
      });
      expect(await audited()).toHaveLength(1);
    });

    it('and not one on a payment that was edited or taken back meanwhile', async () => {
      const id = await submitted();
      await testApp.send('PATCH', `payments/${String(id)}`, {
        cookie: ana.cookie,
        body: formOf({
          version: '1',
          amount: '1',
          paidOn: yesterday,
          method: 'gcash',
          referenceNumber: 'GC-1',
        }),
      });

      for (const refused of [await approve(id), await reject(id)]) {
        expect(refused.status).toBe(409);
        expect(refused.body).toMatchObject({ code: 'payment_changed' });
      }
      await testApp.send('POST', `payments/${String(id)}/cancel`, { cookie: ana.cookie });
      expect((await approve(id, { version: 3 })).body).toMatchObject({ code: 'already_reviewed' });
      expect(await audited()).toEqual([]);
    });
  });

  it('is only for the admins of the HOA', async () => {
    const id = await withPhoto();
    const owner = await createAccount(testApp.auth, testDatabase.db, 'Sam Navarro', {
      productOwner: true,
    });
    const sam = { cookie: await signInCookie(testApp.auth, owner.email) };

    for (const who of [ana, guard, sam]) {
      for (const refused of [
        await get('payment-reviews', who),
        await reviewOf(id, who),
        await receiptOf(id, who),
        await approve(id, {}, who),
        await reject(id, {}, who),
      ]) {
        expect(refused.status).toBe(403);
      }
    }
    for (const refused of [
      await reviewOf(id, liza),
      await receiptOf(id, liza),
      await approve(id, {}, liza),
      await reject(id, {}, liza),
    ]) {
      expect(refused.status).toBe(404);
    }
    expect(await rowOf(id)).toMatchObject({ status: 'pending', version: 1 });
  });

  describe('the warning about a reused receipt', () => {
    it('names the earlier payments, also after their file was deleted', async () => {
      const first = await withPhoto();
      await approve(first, { referenceNumber: 'GC-1' });
      await testApp.cleanUpReceipts(new Date());

      const same = await withPhoto(photo, ben, lot6);
      const alike = await withPhoto(await capturedAgain(photo), ben, lot6);

      const earlier = { lot: { id: lot5, name: 'Lot 5' }, paidOn: yesterday, status: 'approved' };
      expect((await reviewOf(same)).body).toMatchObject({
        possiblyReused: [{ ...earlier, paymentId: first, identical: true }],
      });
      expect((await reviewOf(alike)).body).toMatchObject({
        possiblyReused: [{ identical: false }],
      });
      expect((await reviewOf(first)).body).toMatchObject({ possiblyReused: [] });
    });

    it('does not stop the approval', async () => {
      await withPhoto();
      const copy = await withPhoto();

      expect((await approve(copy, { referenceNumber: 'GC-2' })).status).toBe(204);
    });
  });
});
