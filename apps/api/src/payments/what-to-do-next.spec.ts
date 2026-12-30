import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHoa, signedInAs, type TestHoa } from '../../test/hoas.js';
import { addApprovedPayment, addCharge, reverse } from '../../test/payments.js';
import { startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { runInHoa } from '../auth/hoa-scope.js';
import { dayIn, dayOfMonth, monthAfter, monthOf } from './hoa-calendar.js';
import { applyCredit } from './ledger.js';
import { duesSettings, lotDuesOverrides, payments } from './payments.schema.js';

interface Person {
  readonly accountId: number;
  readonly cookie: string;
}

const testDatabase = openTestDatabase();
const today = dayIn('Asia/Manila', new Date());
const thisMonth = monthOf(today);
const nextMonth = monthAfter(thisMonth);
const NEXT_DUE = dayOfMonth(nextMonth, 15);

/** The what-to-do-next spec, for the members of a lot. */
describe('what a member should do next', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let lot5: number;
  let lot6: number;
  let maria: Person;
  let ana: Person;
  let ben: Person;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    greenfield = await createHoa(testDatabase, 'Greenfield Village', ['Lot 5', 'Lot 6']);
    [lot5 = 0, lot6 = 0] = greenfield.lotIds;
    const { hoaId } = greenfield;
    const as = (person: Parameters<typeof signedInAs>[2]): Promise<Person> =>
      signedInAs(testDatabase, testApp.auth, person);
    maria = await as({ name: 'Maria Lim', role: 'hoa_admin', hoaId });
    ana = await as({ name: 'Ana Reyes', role: 'hoa_member', hoaId, lotId: lot5 });
    ben = await as({ name: 'Ben Cruz', role: 'hoa_member', hoaId, lotId: lot6 });
    await testDatabase.across((tx) =>
      tx.insert(duesSettings).values({
        hoaId,
        monthlyAmount: 150_000,
        billedThrough: thisMonth,
        paymentDetails: 'Cash at the office',
      }),
    );
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  const get = (path: string, { cookie }: Person) => testApp.send('GET', path, { cookie });
  const own = async (who = ana) => (await get('bills/own?page=1&pageSize=50', who)).body;
  const paymentOf = (id: number, who = ana) => get(`payments/${String(id)}`, who);
  const charge = (amount: number, dueOn: string, lotId = lot5) =>
    testDatabase.across((tx) =>
      addCharge(tx, { hoaId: greenfield.hoaId, lotId }, { amount, dueOn }),
    );
  const approved = (amount: number) =>
    testDatabase.across((tx) =>
      addApprovedPayment(
        tx,
        { hoaId: greenfield.hoaId, lotId: lot5, accountId: ana.accountId },
        amount,
        { reviewedByAccountId: maria.accountId },
      ),
    );
  const useMoney = () =>
    runInHoa(testDatabase.db, greenfield.hoaId, (data) => applyCredit(data, [lot5]));
  const send = async (amount: number, more: Partial<typeof payments.$inferInsert> = {}) => {
    const [row] = await testDatabase.across((tx) =>
      tx
        .insert(payments)
        .values({
          hoaId: greenfield.hoaId,
          lotId: lot5,
          submittedByAccountId: ana.accountId,
          amountClaimed: amount,
          paidOn: today,
          method: 'gcash',
          submissionKey: crypto.randomUUID(),
          ...more,
        })
        .returning({ id: payments.id }),
    );
    return row?.id ?? 0;
  };

  describe('about their bills', () => {
    it('says what is late and what is next', async () => {
      await charge(150_000, '2026-01-15');
      await charge(50_000, NEXT_DUE);
      await charge(99_000, '2026-01-15', lot6);

      expect(await own()).toMatchObject({
        toPay: {
          today,
          beingChecked: null,
          overdue: { amount: 150_000, bills: 1, dueOn: '2026-01-15', description: 'Road repair' },
          next: { amount: 50_000, bills: 1, dueOn: NEXT_DUE },
          nextDues: null,
        },
      });
    });

    it('takes off what was sent and still waits, but not what was rejected', async () => {
      await charge(150_000, '2026-01-15');
      await charge(50_000, NEXT_DUE);
      await send(150_000);
      await send(20_000, {
        status: 'rejected',
        rejectionReason: 'Not in our records',
        reviewedByAccountId: maria.accountId,
        reviewedAt: new Date(),
      });

      expect(await own()).toMatchObject({
        // Nothing is paid until an admin says so.
        balance: 200_000,
        toPay: {
          beingChecked: { amount: 150_000, sentOn: today },
          overdue: null,
          next: { amount: 50_000 },
        },
      });
    });

    it('says when the next dues come once nothing is open', async () => {
      expect(await own()).toMatchObject({
        toPay: {
          overdue: null,
          next: null,
          nextDues: { month: nextMonth, amount: 150_000 },
        },
      });

      await testDatabase.across((tx) =>
        tx.insert(lotDuesOverrides).values({
          hoaId: greenfield.hoaId,
          lotId: lot5,
          startsOn: nextMonth,
          monthlyAmount: 200_000,
        }),
      );
      expect(await own()).toMatchObject({ toPay: { nextDues: { amount: 200_000 } } });
      expect(await own(ben)).toMatchObject({ toPay: { nextDues: { amount: 150_000 } } });
    });

    it('promises no dues when the HOA has set no amount', async () => {
      await testDatabase.across((tx) =>
        tx
          .update(duesSettings)
          .set({ monthlyAmount: null })
          .where(eq(duesSettings.hoaId, greenfield.hoaId)),
      );

      expect(await own()).toMatchObject({ toPay: { nextDues: null } });
    });
  });

  describe('about a payment', () => {
    it('has no more to tell while it waits', async () => {
      const id = await send(150_000);

      expect((await paymentOf(id)).body).toMatchObject({
        status: 'pending',
        timeZone: 'Asia/Manila',
        recordedByAdmin: false,
        submittedAt: expect.any(String),
        reviewedAt: null,
        cancelledAt: null,
        reversedAt: null,
        usedFor: [],
      });
    });

    it('says which bills an approved one paid, and how much of each', async () => {
      await charge(100_000, '2026-01-15');
      await charge(100_000, NEXT_DUE);
      const id = await approved(150_000);
      await useMoney();

      const { body } = await paymentOf(id);

      expect(body).toMatchObject({
        reviewedAt: expect.any(String),
        usedFor: [
          { description: 'Road repair', month: null, amount: 100_000, isPaid: true },
          { amount: 50_000, isPaid: false, usedAt: expect.any(String) },
        ],
      });
      // Who reviewed it is not for members.
      expect(JSON.stringify(body)).not.toMatch(/reviewedBy|submittedBy|Maria/);
    });

    it('says when it was reversed, and that it paid nothing then', async () => {
      await charge(100_000, '2026-01-15');
      const id = await approved(100_000);
      await useMoney();
      await testDatabase.across((tx) =>
        reverse(tx, { hoaId: greenfield.hoaId, accountId: maria.accountId }, { paymentId: id }),
      );

      expect((await paymentOf(id)).body).toMatchObject({
        reversedAt: expect.any(String),
        usedFor: [],
      });
    });

    it('says when it was cancelled', async () => {
      const id = await send(150_000);
      await testApp.send('POST', `payments/${String(id)}/cancel`, { cookie: ana.cookie });

      expect((await paymentOf(id)).body).toMatchObject({
        status: 'cancelled',
        cancelledAt: expect.any(String),
      });
    });

    it('says that an admin put it in', async () => {
      const id = await send(150_000, {
        submittedByAccountId: maria.accountId,
        reviewedByAccountId: maria.accountId,
        reviewedAt: new Date(),
        status: 'approved',
        amountReceived: 150_000,
        referenceNumber: 'CASH',
      });

      expect((await paymentOf(id)).body).toMatchObject({ recordedByAdmin: true });
    });

    it('is not there for another lot', async () => {
      const id = await send(150_000);

      expect((await paymentOf(id, ben)).status).toBe(404);
    });
  });
});
