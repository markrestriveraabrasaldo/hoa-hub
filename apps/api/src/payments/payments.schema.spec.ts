import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createHoa, type TestHoa } from '../../test/hoas.js';
import { openTestDatabase } from '../../test/test-database.js';
import { accounts } from '../auth/auth.schema.js';
import type { Transaction } from '../auth/hoa-scope.js';
import {
  allocations,
  charges,
  duesSettings,
  lotDuesOverrides,
  payments,
  refunds,
  reversals,
} from './payments.schema.js';

const testDatabase = openTestDatabase();

type NewCharge = typeof charges.$inferInsert;
type NewPayment = typeof payments.$inferInsert;

/** Runs one insert in its own transaction. Gives back the rule that stopped it, or nothing. */
async function rejectedBy(
  work: (tx: Transaction) => Promise<unknown>,
): Promise<string | undefined> {
  try {
    await testDatabase.across(work);
  } catch (error) {
    const cause = error instanceof Error ? error.cause : undefined;
    return cause !== null && typeof cause === 'object' && 'constraint' in cause
      ? String(cause.constraint)
      : `no constraint named: ${String(error)}`;
  }
  return undefined;
}

let greenfield: TestHoa;
let westwood: TestHoa;
let anaId: number;
let lotId: number;

beforeEach(async () => {
  await testDatabase.reset();
  greenfield = await createHoa(testDatabase, 'Greenfield Homes', ['Lot 5', 'Lot 6']);
  westwood = await createHoa(testDatabase, 'Westwood HOA', ['Lot 5']);
  lotId = greenfield.lotIds[0] ?? 0;
  const [ana] = await testDatabase.db
    .insert(accounts)
    .values({ name: 'Ana Reyes', email: 'ana.reyes@hoa-hub.test' })
    .returning({ id: accounts.id });
  anaId = ana?.id ?? 0;
});

afterAll(async () => {
  await testDatabase.close();
});

function dues(changes: Partial<NewCharge> = {}): NewCharge {
  return {
    hoaId: greenfield.hoaId,
    lotId,
    kind: 'monthly_dues',
    month: '2026-12-01',
    amount: 150_000,
    dueOn: '2026-12-15',
    ...changes,
  };
}

function payment(changes: Partial<NewPayment> = {}): NewPayment {
  return {
    hoaId: greenfield.hoaId,
    lotId,
    submittedByAccountId: anaId,
    amountClaimed: 150_000,
    paidOn: '2026-12-20',
    method: 'gcash',
    submissionKey: randomUUID(),
    ...changes,
  };
}

function approved(changes: Partial<NewPayment> = {}): NewPayment {
  return payment({
    status: 'approved',
    amountReceived: 150_000,
    referenceNumber: `GC-${randomUUID()}`,
    reviewedByAccountId: anaId,
    reviewedAt: new Date(),
    ...changes,
  });
}

const addCharge = (values: NewCharge) => rejectedBy((tx) => tx.insert(charges).values(values));
const addPayment = (values: NewPayment) => rejectedBy((tx) => tx.insert(payments).values(values));

async function idOfNew(values: NewPayment): Promise<number> {
  const [row] = await testDatabase.across((tx) =>
    tx.insert(payments).values(values).returning({ id: payments.id }),
  );
  return row?.id ?? 0;
}

/** An approved payment that was reversed, such as one sent for the wrong lot. */
async function idOfReversed(changes: Partial<NewPayment>): Promise<number> {
  const paymentId = await idOfNew(approved(changes));
  await testDatabase.across((tx) =>
    tx.insert(reversals).values({
      hoaId: greenfield.hoaId,
      paymentId,
      reason: 'Wrong lot',
      reversedByAccountId: anaId,
    }),
  );
  return paymentId;
}

describe('charges', () => {
  it('holds one monthly bill per lot and month', async () => {
    expect(await addCharge(dues())).toBeUndefined();

    expect(await addCharge(dues())).toBe('charges_lot_id_month_unique');
    expect(await addCharge(dues({ month: '2027-01-01' }))).toBeUndefined();
    expect(await addCharge(dues({ lotId: greenfield.lotIds[1] ?? 0 }))).toBeUndefined();
  });

  it('allows any number of one-off charges, each with a description', async () => {
    const penalty = dues({ kind: 'one_off', month: null, description: 'Late payment penalty' });

    expect(await addCharge(penalty)).toBeUndefined();
    expect(await addCharge(penalty)).toBeUndefined();
    expect(await addCharge({ ...penalty, description: null })).toBe(
      'charges_description_only_for_one_off',
    );
    expect(await addCharge({ ...penalty, description: 'x'.repeat(201) })).toBe(
      'charges_description_length',
    );
  });

  it('refuses a month that does not start on the 1st, a bad amount and another HOA’s lot', async () => {
    expect(await addCharge(dues({ month: '2026-12-02' }))).toBe('charges_month_first_of_month');
    expect(await addCharge(dues({ amount: 0 }))).toBe('charges_amount_valid');
    expect(await addCharge(dues({ amount: 1_000_000_001 }))).toBe('charges_amount_valid');
    expect(await addCharge(dues({ lotId: westwood.lotIds[0] ?? 0 }))).toBe(
      'charges_lot_in_same_hoa',
    );
  });
});

describe('payments', () => {
  it('saves one payment per submission key, however often it is sent', async () => {
    const submissionKey = randomUUID();
    expect(await addPayment(payment({ submissionKey }))).toBeUndefined();

    expect(await addPayment(payment({ submissionKey }))).toBe(
      'payments_hoa_id_submission_key_unique',
    );
  });

  it('refuses a reference number already used in the HOA, however it is typed', async () => {
    expect(await addPayment(approved({ referenceNumber: 'GC-7781 2234' }))).toBeUndefined();

    for (const referenceNumber of ['GC-7781 2234', 'gc 77812234', '\tGc7781-2234 ']) {
      expect(await addPayment(payment({ referenceNumber }))).toBe(
        'payments_hoa_id_reference_key_unique',
      );
    }
    expect(await addPayment(payment({ referenceNumber: 'GC-7781 2235' }))).toBeUndefined();
  });

  it('allows the same reference number in another HOA', async () => {
    await addPayment(payment({ referenceNumber: 'GC-7781 2234' }));

    const elsewhere = { hoaId: westwood.hoaId, lotId: westwood.lotIds[0] ?? 0 };
    expect(
      await addPayment(payment({ ...elsewhere, referenceNumber: 'GC-7781 2234' })),
    ).toBeUndefined();
  });

  it('frees a reference number once its payment is rejected or cancelled', async () => {
    const referenceNumber = 'GC-7781 2234';
    await addPayment(
      payment({
        referenceNumber,
        status: 'rejected',
        rejectionReason: 'No matching GCash transfer found',
        reviewedByAccountId: anaId,
        reviewedAt: new Date(),
      }),
    );
    await addPayment(payment({ referenceNumber, status: 'cancelled' }));

    expect(await addPayment(payment({ referenceNumber }))).toBeUndefined();
  });

  it('allows any number of cash payments without a number, and of photos without one', async () => {
    for (const referenceNumber of ['CASH', 'cash', null, null]) {
      expect(await addPayment(payment({ referenceNumber }))).toBeUndefined();
    }
    expect(await addPayment(payment({ referenceNumber: ' - ' }))).toBe(
      'payments_reference_number_length',
    );
  });

  it('lets a payment moved to the right lot keep its reference number, once', async () => {
    const referenceNumber = 'GC-7781 2234';
    const replacesPaymentId = await idOfReversed({ referenceNumber });
    const moved = { lotId: greenfield.lotIds[1] ?? 0, referenceNumber, replacesPaymentId };

    expect(await addPayment(approved(moved))).toBeUndefined();
    expect(await addPayment(approved(moved))).toBe('payments_replaces_payment_id_unique');
    // Nobody else can use the number.
    expect(await addPayment(payment({ referenceNumber }))).toBe(
      'payments_hoa_id_reference_key_unique',
    );
  });

  it('refuses a moved payment with another number than the one it replaces', async () => {
    const replacesPaymentId = await idOfReversed({ referenceNumber: 'GC-1111' });
    await addPayment(approved({ referenceNumber: 'GC-2222' }));
    const moved = { lotId: greenfield.lotIds[1] ?? 0, replacesPaymentId };

    for (const referenceNumber of ['GC-2222', 'GC-3333', 'CASH']) {
      expect(await addPayment(approved({ ...moved, referenceNumber }))).toBe(
        'payments_replaces_payment_with_same_reference',
      );
    }
    // The same number, typed in another way.
    expect(await addPayment(approved({ ...moved, referenceNumber: 'gc 1111' }))).toBeUndefined();
  });

  it('refuses to replace a payment that is not reversed', async () => {
    const referenceNumber = 'GC-7781 2234';
    const rule = 'payments_replaces_reversed_payment';
    const replacesPaymentId = await idOfNew(approved({ referenceNumber }));

    expect(await addPayment(payment({ referenceNumber, replacesPaymentId }))).toBe(rule);
    expect(await addPayment(approved({ referenceNumber, replacesPaymentId }))).toBe(rule);

    const otherId = await idOfNew(approved());
    const pointAtLive = rejectedBy((tx) =>
      tx.update(payments).set({ replacesPaymentId }).where(eq(payments.id, otherId)),
    );
    expect(await pointAtLive).toBe(rule);
  });

  it('is never half reviewed', async () => {
    const complete = 'payments_approved_is_complete';
    expect(await addPayment(approved({ amountReceived: null }))).toBe(complete);
    expect(await addPayment(approved({ referenceNumber: null }))).toBe(complete);
    expect(await addPayment(payment({ amountReceived: 150_000 }))).toBe(complete);
    expect(await addPayment(approved({ reviewedByAccountId: null }))).toBe(
      'payments_reviewed_has_reviewer',
    );
    expect(await addPayment(approved({ status: 'rejected', amountReceived: null }))).toBe(
      'payments_rejected_has_reason',
    );
  });

  it('refuses a bad amount and another HOA’s lot', async () => {
    expect(await addPayment(payment({ amountClaimed: 0 }))).toBe('payments_amount_claimed_valid');
    expect(await addPayment(payment({ lotId: westwood.lotIds[0] ?? 0 }))).toBe(
      'payments_lot_in_same_hoa',
    );
  });
});

describe('the rest of the ledger', () => {
  it('ties money only to bills of the same HOA', async () => {
    const paymentId = await idOfNew(approved());
    const [bill] = await testDatabase.across((tx) =>
      tx
        .insert(charges)
        .values(dues({ hoaId: westwood.hoaId, lotId: westwood.lotIds[0] ?? 0 }))
        .returning({ id: charges.id }),
    );
    const across = { paymentId, chargeId: bill?.id ?? 0, amount: 100 };

    for (const { hoaId } of [greenfield, westwood]) {
      expect(await rejectedBy((tx) => tx.insert(allocations).values({ hoaId, ...across }))).toMatch(
        /^allocations_(?:charge|payment)_in_same_hoa$/,
      );
    }
  });

  it('reverses one payment or one refund, once, and with a reason', async () => {
    const { hoaId } = greenfield;
    const paymentId = await idOfNew(approved());
    const [refund] = await testDatabase.across((tx) =>
      tx
        .insert(refunds)
        .values({
          hoaId,
          lotId,
          amount: 50_000,
          method: 'gcash',
          referenceNumber: 'GC-1',
          recordedByAccountId: anaId,
        })
        .returning({ id: refunds.id }),
    );
    const refundId = refund?.id ?? 0;
    const reverse = (changes: Partial<typeof reversals.$inferInsert>) =>
      rejectedBy((tx) =>
        tx.insert(reversals).values({
          hoaId,
          reason: 'Bank transfer was returned',
          reversedByAccountId: anaId,
          ...changes,
        }),
      );

    expect(await reverse({})).toBe('reversals_one_target');
    expect(await reverse({ paymentId, refundId })).toBe('reversals_one_target');
    expect(await reverse({ paymentId, reason: '' })).toBe('reversals_reason_length');
    expect(await reverse({ paymentId })).toBeUndefined();
    expect(await reverse({ paymentId })).toBe('reversals_payment_id_unique');
    expect(await reverse({ refundId })).toBeUndefined();
    expect(await reverse({ refundId })).toBe('reversals_refund_id_unique');
  });

  it('has one row of settings per HOA, with the defaults of the proposal', async () => {
    const { hoaId } = greenfield;
    const [settings] = await testDatabase.across((tx) =>
      tx.insert(duesSettings).values({ hoaId }).returning(),
    );

    expect(settings).toMatchObject({
      monthlyAmount: null,
      currency: 'PHP',
      timeZone: 'Asia/Manila',
      dueDay: 15,
      partialPaymentsAllowed: true,
      paymentDetails: null,
    });
    expect(await rejectedBy((tx) => tx.insert(duesSettings).values({ hoaId }))).toBe(
      'dues_settings_hoa_id_unique',
    );
  });

  it('starts a custom amount on the 1st of a month', async () => {
    const custom = { hoaId: greenfield.hoaId, lotId, monthlyAmount: 200_000 };
    const add = (startsOn: string) =>
      rejectedBy((tx) => tx.insert(lotDuesOverrides).values({ ...custom, startsOn }));

    expect(await add('2027-01-15')).toBe('lot_dues_overrides_starts_on_first_of_month');
    expect(await add('2027-01-01')).toBeUndefined();
    expect(await add('2027-01-01')).toBe('lot_dues_overrides_lot_id_starts_on_unique');
  });
});
