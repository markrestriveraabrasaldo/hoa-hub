import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createHoa } from '../../test/hoas.js';
import {
  addApprovedPayment,
  addCharge,
  addRefund,
  type LedgerOf,
  reverse,
} from '../../test/payments.js';
import { openTestDatabase } from '../../test/test-database.js';
import { accounts } from '../auth/auth.schema.js';
import { type HoaData, runInHoa } from '../auth/hoa-scope.js';
import { applyCredit, moneyOf } from './ledger.js';
import { allocations } from './payments.schema.js';

const testDatabase = openTestDatabase();

/** Lets nobody through until this many have arrived. */
function barrier(count: number): () => Promise<void> {
  let arrived = 0;
  let open: () => void;
  const opened = new Promise<void>((resolve) => {
    open = resolve;
  });
  return () => {
    arrived += 1;
    if (arrived === count) {
      open();
    }
    return opened;
  };
}

describe('the ledger of a lot', () => {
  let lot5: LedgerOf;
  let lot6: LedgerOf;

  beforeEach(async () => {
    await testDatabase.reset();
    const { hoaId, lotIds } = await createHoa(testDatabase, 'Greenfield Homes', ['Lot 5', 'Lot 6']);
    const [maria] = await testDatabase.db
      .insert(accounts)
      .values({ name: 'Maria Lim', email: 'maria.lim@hoa-hub.test' })
      .returning({ id: accounts.id });
    const accountId = maria?.id ?? 0;
    lot5 = { hoaId, lotId: lotIds[0] ?? 0, accountId };
    lot6 = { hoaId, lotId: lotIds[1] ?? 0, accountId };
  });

  afterAll(async () => {
    await testDatabase.close();
  });

  const inHoa = <T>(work: (data: HoaData) => Promise<T>): Promise<T> =>
    runInHoa(testDatabase.db, lot5.hoaId, work);

  it('matches an example worked out by hand', async () => {
    await inHoa(async (data) => {
      const { tx } = data;
      expect(await moneyOf(data, lot5.lotId)).toEqual({ balance: 0, credit: 0 });

      // October, November and December dues of 1,500.00 and a 500.00 repair: 5,000.00 billed.
      const october = await addCharge(tx, lot5, { amount: 150_000, dueOn: '2026-10-15' });
      const repair = await addCharge(tx, lot5, { amount: 50_000, dueOn: '2026-10-31' });
      const november = await addCharge(tx, lot5, { amount: 150_000, dueOn: '2026-11-15' });
      await addCharge(tx, lot5, { amount: 150_000, dueOn: '2026-12-15' });
      expect(await moneyOf(data, lot5.lotId)).toEqual({ balance: 500_000, credit: 0 });

      // 1,800.00 received: October is paid, and 300.00 goes to the repair.
      const first = await addApprovedPayment(tx, lot5, 180_000);
      await applyCredit(data, [lot5.lotId]);
      expect(await moneyOf(data, lot5.lotId)).toEqual({ balance: 320_000, credit: 0 });

      // 4,000.00 received: pays the 3,200.00 that is left. 800.00 is credit.
      const second = await addApprovedPayment(tx, lot5, 400_000);
      await applyCredit(data, [lot5.lotId]);
      expect(await moneyOf(data, lot5.lotId)).toEqual({ balance: 0, credit: 80_000 });

      // 300.00 of it is sent back: 500.00 credit.
      const refundId = await addRefund(tx, lot5, 30_000);
      expect(await moneyOf(data, lot5.lotId)).toEqual({ balance: 0, credit: 50_000 });

      // January dues of 1,500.00 use the 500.00. 1,000.00 is owed.
      await addCharge(tx, lot5, { amount: 150_000, dueOn: '2027-01-15' });
      await applyCredit(data, [lot5.lotId]);
      expect(await moneyOf(data, lot5.lotId)).toEqual({ balance: 100_000, credit: 0 });

      // The first payment bounced: its 1,800.00 is owed again.
      await reverse(tx, lot5, { paymentId: first });
      expect(await moneyOf(data, lot5.lotId)).toEqual({ balance: 280_000, credit: 0 });

      // The refund never arrived: its 300.00 is credit again, and pays the oldest charge.
      await reverse(tx, lot5, { refundId });
      expect(await moneyOf(data, lot5.lotId)).toEqual({ balance: 280_000, credit: 30_000 });
      await applyCredit(data, [lot5.lotId]);
      expect(await moneyOf(data, lot5.lotId)).toEqual({ balance: 250_000, credit: 0 });

      const rows = await tx
        .select({
          paymentId: allocations.paymentId,
          chargeId: allocations.chargeId,
          amount: allocations.amount,
        })
        .from(allocations)
        .orderBy(allocations.id);
      expect(rows.slice(0, 2)).toEqual([
        { paymentId: first, chargeId: october, amount: 150_000 },
        { paymentId: first, chargeId: repair, amount: 30_000 },
      ]);
      expect(rows.slice(2, 4)).toEqual([
        { paymentId: second, chargeId: repair, amount: 20_000 },
        { paymentId: second, chargeId: november, amount: 150_000 },
      ]);
      expect(rows.at(-1)).toEqual({ paymentId: second, chargeId: october, amount: 30_000 });
    });
  });

  it('owes a refund back when the money it came from was never received', async () => {
    await inHoa(async (data) => {
      const { tx } = data;
      await addCharge(tx, lot5, { amount: 150_000, dueOn: '2026-10-15' });
      const bounced = await addApprovedPayment(tx, lot5, 200_000);
      await applyCredit(data, [lot5.lotId]);
      await addRefund(tx, lot5, 50_000);

      // The bill of 1,500.00 is unpaid again, and the 500.00 that was sent back is owed too.
      await reverse(tx, lot5, { paymentId: bounced });
      await applyCredit(data, [lot5.lotId]);
      expect(await moneyOf(data, lot5.lotId)).toEqual({ balance: 200_000, credit: 0 });

      await addApprovedPayment(tx, lot5, 200_000);
      await applyCredit(data, [lot5.lotId]);
      expect(await moneyOf(data, lot5.lotId)).toEqual({ balance: 0, credit: 0 });
    });
  });

  it('keeps lots apart, and applies credit to every lot when none is named', async () => {
    await inHoa(async (data) => {
      for (const lot of [lot5, lot6]) {
        await addApprovedPayment(data.tx, lot, 300_000);
        await addCharge(data.tx, lot, { amount: 150_000, dueOn: '2026-12-15' });
      }

      await applyCredit(data, [lot5.lotId]);
      expect(await moneyOf(data, lot5.lotId)).toEqual({ balance: 0, credit: 150_000 });
      expect(await moneyOf(data, lot6.lotId)).toEqual({ balance: 150_000, credit: 300_000 });

      await applyCredit(data);
      expect(await moneyOf(data, lot6.lotId)).toEqual({ balance: 0, credit: 150_000 });
    });
  });

  it('ignores money that is waiting for review or was rejected', async () => {
    await inHoa(async (data) => {
      const notApproved = { amountReceived: null, reviewedByAccountId: null, reviewedAt: null };
      await addApprovedPayment(data.tx, lot5, 150_000, { ...notApproved, status: 'pending' });
      await addApprovedPayment(data.tx, lot5, 150_000, { ...notApproved, status: 'cancelled' });

      expect(await moneyOf(data, lot5.lotId)).toEqual({ balance: 0, credit: 0 });
    });
  });

  it('never uses the same credit twice when two charges come at once', async () => {
    await inHoa((data) => addApprovedPayment(data.tx, lot5, 150_000));

    // Both charges are in before either one looks for credit.
    const bothAdded = barrier(2);
    await Promise.all(
      ['2026-12-15', '2026-12-31'].map((dueOn) =>
        inHoa(async (data) => {
          await addCharge(data.tx, lot5, { amount: 150_000, dueOn });
          await bothAdded();
          await applyCredit(data, [lot5.lotId]);
        }),
      ),
    );

    expect(await inHoa((data) => moneyOf(data, lot5.lotId))).toEqual({
      balance: 150_000,
      credit: 0,
    });
  });
});
