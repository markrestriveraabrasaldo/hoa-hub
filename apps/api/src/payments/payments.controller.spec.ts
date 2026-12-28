import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createAccount, signInCookie } from '../../test/accounts.js';
import { createHoa, requestedBy, signedInAs, type TestHoa } from '../../test/hoas.js';
import { addApprovedPayment, addCharge } from '../../test/payments.js';
import { capturedAgain, cropped, receiptPdf, receiptPng } from '../../test/receipts.js';
import { type Answer, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { memberships } from '../auth/auth.schema.js';
import { dayIn } from './hoa-calendar.js';
import { duesSettings, payments, receipts } from './payments.schema.js';

interface Person {
  readonly accountId: number;
  readonly email: string;
  readonly cookie: string;
}
/** The fields of a form. `undefined` leaves one out. */
type Fields = Readonly<Record<string, string | undefined>>;

const testDatabase = openTestDatabase();
const DAY_MS = 24 * 60 * 60 * 1000;
const RECEIPT = { amount: '1 500 00', reference: '7781 2234 9056', date: '11 08 2026' };
const OTHER_RECEIPT = { amount: '1 500 00', reference: '7782 9164 5530', date: '12 08 2026' };
const MISSING = 999_999;

const today = dayIn('Asia/Manila', new Date());
const daysFromToday = (days: number): string =>
  new Date(Date.parse(today) + days * DAY_MS).toISOString().slice(0, 10);

const problems = z.object({
  fields: z.array(z.object({ field: z.string(), message: z.string() })),
});
const problemOf = ({ body }: Answer) => problems.parse(body).fields[0];
const idOf = ({ body }: Answer): number => z.object({ id: z.number() }).parse(body).id;

const allPayments = () =>
  testDatabase.across((tx) => tx.select().from(payments).orderBy(payments.id));
const allReceipts = () =>
  testDatabase.across((tx) => tx.select().from(receipts).orderBy(receipts.id));

/** The earlier receipt that the newest one looks like. */
const looksLike = async () => (await allReceipts()).at(-1)?.looksLikeReceiptId;

async function setUp(
  hoaId: number,
  paymentDetails: string | null,
  partialPaymentsAllowed = true,
): Promise<void> {
  const settings = { paymentDetails, partialPaymentsAllowed };
  await testDatabase.across((tx) =>
    tx
      .insert(duesSettings)
      .values({ hoaId, ...settings })
      .onConflictDoUpdate({ target: duesSettings.hoaId, set: settings }),
  );
}

function formOf(fields: Fields, file?: { content: Uint8Array; name?: string }): FormData {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    if (value !== undefined) {
      form.set(name, value);
    }
  }
  if (file !== undefined) {
    form.set('receipt', new Blob([new Uint8Array(file.content)]), file.name ?? 'receipt.png');
  }
  return form;
}

const CLAIM = {
  amount: '1500.00',
  paidOn: today,
  method: 'gcash',
  referenceNumber: 'GC-7781 2234',
};

describe('payments', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let westwood: TestHoa;
  let maria: Person;
  let ana: Person;
  let ben: Person;
  let guard: Person;
  let carlo: Person;
  let lot5: number;
  let lot6: number;
  let westLot: number;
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
    westwood = await createHoa(testDatabase, 'Westwood HOA', ['Lot 5']);
    [lot5, lot6] = [greenfield.lotIds[0] ?? 0, greenfield.lotIds[1] ?? 0];
    westLot = westwood.lotIds[0] ?? 0;
    const { hoaId } = greenfield;
    const as = (person: Parameters<typeof signedInAs>[2]): Promise<Person> =>
      signedInAs(testDatabase, testApp.auth, person);
    maria = await as({ name: 'Maria Lim', role: 'hoa_admin', hoaId });
    ana = await as({ name: 'Ana Reyes', role: 'hoa_member', hoaId, lotId: lot5 });
    ben = await as({ name: 'Ben Cruz', role: 'hoa_member', hoaId, lotId: lot6 });
    guard = await as({ name: 'Rico Santos', role: 'security', hoaId });
    carlo = await as({
      name: 'Carlo Diaz',
      role: 'hoa_member',
      hoaId: westwood.hoaId,
      lotId: westLot,
    });
    await setUp(hoaId, 'GCash 0917 000 0000');
    await setUp(westwood.hoaId, 'Cash at the office');
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  const get = (path: string, { cookie }: { cookie: string }) =>
    testApp.send('GET', path, { cookie });
  const historyOf = (lotId: number, who: { cookie: string }) =>
    get(`lots/${String(lotId)}/payments?page=1&pageSize=50`, who);
  const paymentOf = (id: number, who: { cookie: string }) => get(`payments/${String(id)}`, who);

  /** Submits as Ana for Lot 5, unless told otherwise. */
  function submit(
    fields: Fields = {},
    file?: { content: Uint8Array; name?: string },
    who: { cookie: string } = ana,
    lotId = lot5,
  ): Promise<Answer> {
    const body = formOf({ submissionKey: randomUUID(), ...CLAIM, ...fields }, file);
    return testApp.send('POST', `lots/${String(lotId)}/payments`, { cookie: who.cookie, body });
  }

  const submitPhoto = (content: Uint8Array, who?: { cookie: string }, lotId?: number) =>
    submit({ referenceNumber: undefined }, { content }, who, lotId);

  const edit = (
    id: number,
    fields: Fields = {},
    file?: { content: Uint8Array },
    who: { cookie: string } = ana,
  ) =>
    testApp.send('PATCH', `payments/${String(id)}`, {
      cookie: who.cookie,
      body: formOf({ version: '1', ...CLAIM, ...fields }, file),
    });
  const cancel = (id: number, who: { cookie: string } = ana) =>
    testApp.send('POST', `payments/${String(id)}/cancel`, { cookie: who.cookie });

  const setStatus = (id: number, status: 'approved' | 'rejected') =>
    testDatabase.across((tx) =>
      tx
        .update(payments)
        .set({
          status,
          reviewedAt: new Date(),
          reviewedByAccountId: maria.accountId,
          ...(status === 'approved'
            ? { amountReceived: 150_000 }
            : { rejectionReason: 'Not found' }),
        })
        .where(eq(payments.id, id)),
    );
  const owe = (amount: number) =>
    testDatabase.across((tx) =>
      addCharge(tx, { hoaId: greenfield.hoaId, lotId: lot5 }, { amount, dueOn: '2026-11-15' }),
    );

  /** Asks as everyone who may not see or send payments. */
  async function refusedForOthers(...asks: ((who: { cookie: string }) => Promise<Answer>)[]) {
    const { hoaId } = greenfield;
    const owner = await createAccount(testApp.auth, testDatabase.db, 'Sam Navarro', {
      productOwner: true,
    });
    const waiting = await requestedBy(testDatabase, testApp.auth, {
      name: 'Pia Gomez',
      hoaId,
      lotId: lot5,
    });
    const cookies = await Promise.all(
      [owner, waiting].map(({ email }) => signInCookie(testApp.auth, email)),
    );
    for (const cookie of [guard.cookie, ...cookies]) {
      for (const ask of asks) {
        expect((await ask({ cookie })).status).toBe(403);
      }
    }
    expect((await testApp.send('GET', 'payment-page')).status).toBe(401);
  }

  describe('the payment page', () => {
    it('shows where to pay and what the lot owes', async () => {
      await owe(150_000);

      const page = await get('payment-page', ana);

      expect(page.status).toBe(200);
      expect(page.body).toEqual({
        lot: { id: lot5, name: 'Lot 5' },
        hoaName: 'Greenfield Homes',
        currency: 'PHP',
        balance: 150_000,
        credit: 0,
        partialPaymentsAllowed: true,
        paymentDetails: 'GCash 0917 000 0000',
      });
      expect((await get('payment-page', carlo)).body).toMatchObject({
        hoaName: 'Westwood HOA',
        paymentDetails: 'Cash at the office',
      });
    });

    it('has no details until an admin sets them, and then takes no payment', async () => {
      await setUp(greenfield.hoaId, null);

      expect((await get('payment-page', ana)).body).toMatchObject({ paymentDetails: null });
      const refused = await submit();

      expect(refused.status).toBe(409);
      expect(refused.body).toMatchObject({ code: 'payments_not_set_up' });
      expect(await allPayments()).toEqual([]);
    });

    it('is for members only', async () => {
      await refusedForOthers((who) => get('payment-page', who));
      expect((await get('payment-page', maria)).status).toBe(403);
    });
  });

  describe('submitting', () => {
    it('saves a payment with a reference number, waiting for review', async () => {
      const sent = await submit();

      expect(sent.status).toBe(201);
      const saved = {
        id: idOf(sent),
        status: 'pending',
        amountClaimed: 150_000,
        amountReceived: null,
        currency: 'PHP',
        paidOn: today,
        method: 'gcash',
        referenceNumber: 'GC-7781 2234',
        extraMoney: 'credit',
        hasReceipt: false,
        rejectionReason: null,
        version: 1,
      };
      expect((await paymentOf(idOf(sent), ana)).body).toMatchObject(saved);
      expect((await historyOf(lot5, ana)).body).toMatchObject({ total: 1, items: [saved] });
      expect((await allPayments())[0]).toMatchObject({
        hoaId: greenfield.hoaId,
        lotId: lot5,
        submittedByAccountId: ana.accountId,
      });
    });

    it.each<[string, (picture: Buffer) => Promise<Buffer> | Buffer, string]>([
      ['a JPG photo', (picture) => sharp(picture).jpeg().toBuffer(), 'image/jpeg'],
      ['a PNG photo', (picture) => picture, 'image/png'],
      ['a PDF', () => receiptPdf(RECEIPT), 'application/pdf'],
    ])('saves a payment with %s and no reference number', async (_, fileFrom, type) => {
      const content = await fileFrom(photo);
      const sent = await submit({ referenceNumber: '' }, { content });

      expect(sent.status).toBe(201);
      expect((await paymentOf(idOf(sent), ana)).body).toMatchObject({
        referenceNumber: null,
        hasReceipt: true,
      });
      const [receipt] = await allReceipts();
      expect(receipt).toMatchObject({ paymentId: idOf(sent), fileType: type, deleteAfter: null });
      expect([...testApp.files.files.keys()]).toEqual([receipt?.fileKey]);
    });

    it('asks for a photo or a reference number when there is neither', async () => {
      const refused = await submit({ referenceNumber: '  ' });

      expect(refused.status).toBe(400);
      expect(problemOf(refused)).toEqual({
        field: 'receipt',
        message: 'Add a receipt photo or type the reference number.',
      });
    });

    it('refuses a bad amount', async () => {
      for (const amount of ['0', '-1500', '1500.005', 'a lot', '10000000.01', '', undefined]) {
        const refused = await submit({ amount });
        expect(refused.status).toBe(400);
        expect(problemOf(refused)?.field).toBe('amount');
      }
      expect(await allPayments()).toEqual([]);
    });

    it('refuses a date in the future or more than a year ago', async () => {
      for (const paidOn of [daysFromToday(1), daysFromToday(-367), 'yesterday', '2026-02-30']) {
        const refused = await submit({ paidOn });
        expect(refused.status).toBe(400);
        expect(problemOf(refused)?.field).toBe('paidOn');
      }
      expect((await submit({ paidOn: daysFromToday(-364) })).status).toBe(201);
    });

    it('refuses a method or a choice it does not know, and fields that are not its own', async () => {
      for (const fields of [
        { method: 'cheque' },
        { extraMoney: 'keep' },
        { status: 'approved' },
        { submissionKey: 'again' },
        { referenceNumber: '- -' },
      ]) {
        expect((await submit(fields)).status).toBe(400);
      }
      expect(await allPayments()).toEqual([]);
    });

    it('refuses a file that is not a photo or a PDF, whatever it is named', async () => {
      const content = new TextEncoder().encode('<script>alert(1)</script>');
      const refused = await submit({}, { content, name: 'receipt.jpg' });

      expect(refused.status).toBe(400);
      expect(problemOf(refused)?.field).toBe('receipt');
      expect(await allPayments()).toEqual([]);
      expect(await allReceipts()).toEqual([]);
      expect(testApp.files.files.size).toBe(0);
    });

    it('refuses a file over 10 MB', async () => {
      const refused = await submit({}, { content: new Uint8Array(10 * 1024 * 1024 + 1) });

      expect(refused.status).toBe(400);
      expect(problemOf(refused)).toEqual({
        field: 'receipt',
        message: 'Use a file of at most 10 MB.',
      });
      expect(await allPayments()).toEqual([]);
    });

    it('saves one payment for a double tap and for a retry', async () => {
      const fields = { submissionKey: randomUUID() };
      const answers = await Promise.all([
        submit(fields, { content: photo }),
        submit(fields, { content: photo }),
      ]);
      answers.push(await submit(fields, { content: photo }));

      expect(answers.map(({ status }) => status)).toEqual([201, 201, 201]);
      expect(new Set(answers.map(idOf)).size).toBe(1);
      expect(await allPayments()).toHaveLength(1);
      expect((await allReceipts()).filter(({ paymentId }) => paymentId !== null)).toHaveLength(1);
    });

    it('does not give away a payment to someone who sends its key', async () => {
      const submissionKey = randomUUID();
      await submit({ submissionKey });

      expect((await submit({ submissionKey }, undefined, ben, lot6)).status).toBe(404);
    });

    it('saves nothing when the file cannot be stored, and the same form works later', async () => {
      const fields = { submissionKey: randomUUID() };
      testApp.files.goDown();

      const failed = await submit(fields, { content: photo });

      expect(failed.status).toBe(503);
      expect(failed.body).toMatchObject({ code: 'receipt_not_saved' });
      expect(await allPayments()).toEqual([]);
      testApp.files.comeBack();
      expect((await submit(fields, { content: photo })).status).toBe(201);
    });

    it('keeps the wish to get extra money back', async () => {
      await owe(150_000);
      const sent = await submit({ amount: '2000', extraMoney: 'refund' });

      expect((await paymentOf(idOf(sent), ana)).body).toMatchObject({
        amountClaimed: 200_000,
        extraMoney: 'refund',
      });
    });

    it('treats another lot as one that does not exist', async () => {
      for (const lotId of [lot6, westLot, MISSING]) {
        expect((await submit({}, undefined, ana, lotId)).status).toBe(404);
        expect((await historyOf(lotId, ana)).status).toBe(404);
      }
      expect(await allPayments()).toEqual([]);
    });

    it('is for active members only', async () => {
      await refusedForOthers((who) => submit({}, { content: photo }, who));
      expect((await submit({}, undefined, maria)).status).toBe(403);

      await testDatabase.across((tx) =>
        tx
          .update(memberships)
          .set({ status: 'removed' })
          .where(eq(memberships.accountId, ana.accountId)),
      );
      // Being removed signs them out everywhere.
      expect((await submit()).status).toBe(401);
      expect(await allPayments()).toEqual([]);
      expect(testApp.files.files.size).toBe(0);
    });

    it('stops at ten payments waiting for one lot', async () => {
      const sent: Answer[] = [];
      for (let number = 1; number <= 10; number += 1) {
        sent.push(await submit({ referenceNumber: `GC-${String(number)}` }));
      }
      expect(sent.every(({ status }) => status === 201)).toBe(true);

      const refused = await submit({ referenceNumber: 'GC-11' }, { content: photo });

      expect(refused.status).toBe(409);
      expect(refused.body).toMatchObject({ code: 'too_many_waiting' });
      expect(testApp.files.files.size).toBe(0);
      expect((await submit({ referenceNumber: 'GC-11' }, undefined, ben, lot6)).status).toBe(201);
      const [first] = sent;
      await cancel(first === undefined ? 0 : idOf(first));
      expect((await submit({ referenceNumber: 'GC-11B' })).status).toBe(201);
    });
  });

  describe('with partial payments', () => {
    it('on, takes less than the balance', async () => {
      await owe(150_000);

      expect((await submit({ amount: '500' })).status).toBe(201);
    });

    it('off, asks for the full balance', async () => {
      await setUp(greenfield.hoaId, 'GCash 0917 000 0000', false);
      await owe(150_000);

      const refused = await submit({ amount: '1499.99' });

      expect(refused.status).toBe(400);
      expect(problemOf(refused)?.field).toBe('amount');
      expect(problemOf(refused)?.message).toContain('1,500.00');
      expect((await submit({ amount: '1500' })).status).toBe(201);
    });

    it('off, takes any amount in advance when nothing is owed', async () => {
      await setUp(greenfield.hoaId, 'GCash 0917 000 0000', false);

      expect((await submit({ amount: '10' })).status).toBe(201);
    });
  });

  describe('a reused reference number', () => {
    it('is refused, however it is written', async () => {
      await setStatus(idOf(await submit()), 'approved');

      for (const [who, lotId] of [
        [ana, lot5],
        [ben, lot6],
      ] as const) {
        const refused = await submit({ referenceNumber: 'gc 77812234' }, undefined, who, lotId);
        expect(refused.status).toBe(400);
        expect(problemOf(refused)).toEqual({
          field: 'referenceNumber',
          message: 'This reference number was already used for a payment.',
        });
      }
      expect(await allPayments()).toHaveLength(1);
    });

    it('is refused when two members send it at the same moment', async () => {
      const answers = await Promise.all([submit(), submit({}, undefined, ben, lot6)]);

      expect(answers.map(({ status }) => status)).toEqual(expect.arrayContaining([201, 400]));
      expect(await allPayments()).toHaveLength(1);
    });

    it('is fine in another HOA, and after the first payment was rejected or cancelled', async () => {
      const first = idOf(await submit());
      expect((await submit({}, undefined, carlo, westLot)).status).toBe(201);

      await setStatus(first, 'rejected');
      const second = await submit();
      expect(second.status).toBe(201);
      await cancel(idOf(second));
      expect((await submit()).status).toBe(201);
    });
  });

  describe('a reused receipt', () => {
    it('is saved and remembered, also after the first file was deleted', async () => {
      await submitPhoto(photo);
      const [first] = await allReceipts();
      await testDatabase.across((tx) => tx.update(receipts).set({ deleteAfter: new Date() }));
      await testApp.cleanUpReceipts(new Date(Date.now() + 1000));
      expect(testApp.files.files.size).toBe(0);

      const copies = [
        photo,
        await cropped(photo, { top: 0.05, bottom: 0.05, sides: 0.03 }),
        await sharp(photo).resize({ width: 540 }).jpeg({ quality: 50 }).toBuffer(),
        await capturedAgain(photo),
      ];
      for (const copy of copies) {
        expect((await submitPhoto(copy, ben, lot6)).status).toBe(201);
        expect(await looksLike()).not.toBeNull();
      }
      const [, second] = await allReceipts();
      expect(second).toMatchObject({
        looksLikeReceiptId: first?.id,
        exactFingerprint: first?.exactFingerprint,
      });
    });

    it('is not one that only has the same layout and amount', async () => {
      await submitPhoto(photo);

      expect((await submitPhoto(await receiptPng(OTHER_RECEIPT))).status).toBe(201);
      expect(await looksLike()).toBeNull();
    });

    it('says nothing about another HOA', async () => {
      await submitPhoto(photo);
      await submitPhoto(photo, carlo, westLot);

      expect(await looksLike()).toBeNull();
    });
  });

  describe('editing', () => {
    it('changes a payment that waits, and it keeps waiting', async () => {
      const id = idOf(await submit({ amount: '15000' }, { content: photo }));

      expect((await edit(id, { method: 'cash', referenceNumber: '' })).status).toBe(204);

      expect((await paymentOf(id, ana)).body).toMatchObject({
        status: 'pending',
        amountClaimed: 150_000,
        method: 'cash',
        referenceNumber: null,
        hasReceipt: true,
        version: 2,
      });
    });

    it('puts a new photo in place of the old one, and the old file is deleted', async () => {
      const id = idOf(await submitPhoto(photo));
      const [old] = await allReceipts();

      await edit(id, {}, { content: await cropped(photo, { top: 0.05 }) });
      await testApp.cleanUpReceipts(new Date());

      const [before, after] = await allReceipts();
      expect(before).toMatchObject({ id: old?.id, fileKey: null });
      expect(before?.replacedAt).not.toBeNull();
      // It looks like the photo it replaces, which is no reuse.
      expect(after).toMatchObject({ paymentId: id, looksLikeReceiptId: null, deleteAfter: null });
      expect([...testApp.files.files.keys()]).toEqual([after?.fileKey]);
    });

    it('follows the same rules as submitting', async () => {
      await submit({ referenceNumber: 'GC-1' });
      const id = idOf(await submit());

      const refusals = [
        [{ amount: '0' }, 'amount'],
        [{ paidOn: daysFromToday(1) }, 'paidOn'],
        [{ referenceNumber: 'gc1' }, 'referenceNumber'],
        [{ referenceNumber: '' }, 'receipt'],
      ] as const;
      for (const [fields, field] of refusals) {
        const refused = await edit(id, fields);
        expect(refused.status).toBe(400);
        expect(problemOf(refused)?.field).toBe(field);
      }
      expect((await paymentOf(id, ana)).body).toMatchObject({ version: 1 });
    });

    it('is refused for someone who did not see the latest change', async () => {
      const id = idOf(await submit());
      const answers = await Promise.all([edit(id, { amount: '1' }), edit(id, { amount: '2' })]);

      expect(answers.map(({ status }) => status)).toEqual(expect.arrayContaining([204, 409]));
    });

    it('is refused after the review', async () => {
      for (const status of ['approved', 'rejected'] as const) {
        const id = idOf(await submit({ referenceNumber: status }));
        await setStatus(id, status);

        for (const refused of [await edit(id, {}, { content: photo }), await cancel(id)]) {
          expect(refused.status).toBe(409);
          expect(refused.body).toMatchObject({ code: 'payment_not_waiting' });
        }
        expect((await paymentOf(id, ana)).body).toMatchObject({ status, version: 1 });
      }
      expect(testApp.files.files.size).toBe(0);
    });
  });

  describe('cancelling', () => {
    it('takes the payment back, also when it is tapped twice', async () => {
      const id = idOf(await submit());

      expect((await cancel(id)).status).toBe(204);
      expect((await cancel(id)).status).toBe(204);

      expect((await paymentOf(id, ana)).body).toMatchObject({ status: 'cancelled', version: 2 });
    });

    it('deletes the photo 30 days later', async () => {
      await cancel(idOf(await submitPhoto(photo)));

      await testApp.cleanUpReceipts(new Date(Date.now() + 29 * DAY_MS));
      expect(testApp.files.files.size).toBe(1);

      await testApp.cleanUpReceipts(new Date(Date.now() + 30 * DAY_MS + 1000));
      expect(testApp.files.files.size).toBe(0);
      expect(await allReceipts()).toHaveLength(1);
    });
  });

  it('treats a payment of another lot as one that does not exist', async () => {
    const id = idOf(await submit());

    for (const who of [ben, carlo]) {
      for (const refused of [
        await paymentOf(id, who),
        await edit(id, {}, undefined, who),
        await cancel(id, who),
      ]) {
        expect(refused.status).toBe(404);
      }
    }
    expect((await paymentOf(id, ana)).body).toMatchObject({ status: 'pending', version: 1 });
    await refusedForOthers(
      (who) => paymentOf(id, who),
      (who) => historyOf(lot5, who),
      (who) => edit(id, {}, undefined, who),
      (who) => cancel(id, who),
    );
  });

  it('does not show members what was paid before they joined', async () => {
    const id = await testDatabase.across((tx) =>
      addApprovedPayment(
        tx,
        { hoaId: greenfield.hoaId, lotId: lot5, accountId: maria.accountId },
        150_000,
        { createdAt: new Date(Date.now() - 400 * DAY_MS) },
      ),
    );

    expect((await historyOf(lot5, ana)).body).toEqual({ total: 0, items: [] });
    expect((await paymentOf(id, ana)).status).toBe(404);
  });

  describe('the cleanup', () => {
    it('deletes a file that never got its payment, after an hour', async () => {
      await submit({}, { content: photo });
      await testDatabase.across((tx) =>
        tx.update(receipts).set({ paymentId: null, deleteAfter: new Date(Date.now() + 1000) }),
      );

      await testApp.cleanUpReceipts(new Date());
      expect(testApp.files.files.size).toBe(1);
      await testApp.cleanUpReceipts(new Date(Date.now() + 2000));

      expect(testApp.files.files.size).toBe(0);
      expect(await allReceipts()).toEqual([]);
    });

    it('tries again when the storage is down', async () => {
      await cancel(idOf(await submitPhoto(photo)));
      const later = new Date(Date.now() + 31 * DAY_MS);

      testApp.files.goDown();
      await testApp.cleanUpReceipts(later);
      expect((await allReceipts())[0]?.fileKey).not.toBeNull();

      testApp.files.comeBack();
      await testApp.cleanUpReceipts(later);
      expect((await allReceipts())[0]?.fileKey).toBeNull();
      expect(testApp.files.files.size).toBe(0);
    });
  });
});
