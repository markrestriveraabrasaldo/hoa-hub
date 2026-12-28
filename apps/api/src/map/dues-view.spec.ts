import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHoa, requestedBy, signedInAs, type TestHoa } from '../../test/hoas.js';
import { addApprovedPayment, addCharge, addRefund, reverse } from '../../test/payments.js';
import { startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { lots, memberships } from '../auth/auth.schema.js';
import { runInHoa } from '../auth/hoa-scope.js';
import { dayIn, daysBefore } from '../payments/hoa-calendar.js';
import { applyCredit } from '../payments/ledger.js';
import { LotDuesService } from '../payments/lot-dues.service.js';
import type { PointShape } from './geometry.js';
import { mapLots, mapVersions } from './map.schema.js';

const database = openTestDatabase();
let testApp: TestApp;
let greenfield: TestHoa;
let riverside: TestHoa;
/** An admin of Greenfield, and one of Riverside. */
let ana: { accountId: number; cookie: string };
let rico: { accountId: number; cookie: string };

const PIN: PointShape = { type: 'Point', coordinates: [120.735, 15.205] };
const LOTS = ['Lot 1', 'Lot 2', 'Lot 3', 'Lot 4', 'Lot 5', 'Lot 6', 'Lot 7'];
const TODAY = dayIn('Asia/Manila', new Date());
const [LAST_MONTH, THIS_WEEK] = [daysBefore(TODAY, 30), daysBefore(TODAY, 5)];
const NEXT_WEEK = daysBefore(TODAY, -7);
const NOT_FOUND = { status: 404, body: { code: 'not_found' } };

beforeAll(async () => {
  testApp = await startTestApp();
});

beforeEach(async () => {
  await database.reset();
  greenfield = await createHoa(database, 'Greenfield Village', LOTS);
  riverside = await createHoa(database, 'Riverside Homes', ['Lot 1']);
  const { auth } = testApp;
  ana = await signedInAs(database, auth, {
    name: 'Ana Cruz',
    role: 'hoa_admin',
    hoaId: greenfield.hoaId,
  });
  rico = await signedInAs(database, auth, {
    name: 'Rico Diaz',
    role: 'hoa_admin',
    hoaId: riverside.hoaId,
  });
});

afterAll(async () => {
  await testApp.close();
  await database.close();
});

const address = (hoa = greenfield) => `hoas/${String(hoa.hoaId)}/map/dues`;
const view = (cookie: string, hoa = greenfield) => testApp.send('GET', address(hoa), { cookie });
const panel = (cookie: string, lotId: number, hoa = greenfield) =>
  testApp.send('GET', `${address(hoa)}/lots/${String(lotId)}`, { cookie });
/** Lots are numbered from 1, like their names. */
const lot = (number: number) => ({
  hoaId: greenfield.hoaId,
  lotId: greenfield.lotIds[number - 1] ?? 0,
  accountId: ana.accountId,
});

/** Bills a lot and uses its approved money for the oldest bills, as the app does. */
async function ledger(
  number: number,
  { bills, paid }: { bills: readonly (readonly [amount: number, dueOn: string])[]; paid?: number },
): Promise<void> {
  await runInHoa(database.db, greenfield.hoaId, async (data) => {
    for (const [amount, dueOn] of bills) {
      await addCharge(data.tx, lot(number), { amount, dueOn });
    }
    if (paid !== undefined) {
      await addApprovedPayment(data.tx, lot(number), paid);
    }
    await applyCredit(data, [lot(number).lotId]);
  });
}

async function publish(hoa: TestHoa, by: number): Promise<void> {
  const { hoaId, lotIds } = hoa;
  await database.across(async (tx) => {
    const [version] = await tx
      .insert(mapVersions)
      .values({
        hoaId,
        status: 'published',
        number: 1,
        publishedByAccountId: by,
        publishedAt: new Date(),
      })
      .returning({ id: mapVersions.id });
    await tx.insert(mapLots).values(
      lotIds.map((lotId, index) => ({
        hoaId,
        versionId: version?.id ?? 0,
        lotId,
        lotName: `Lot ${String(index + 1)}`,
        shape: PIN,
      })),
    );
  });
}

/** The status of Lot 1, Lot 2 and so on. */
async function statuses(now?: Date): Promise<(string | undefined)[]> {
  const found = await runInHoa(database.db, greenfield.hoaId, (data) =>
    new LotDuesService().statuses(data, now),
  );
  return greenfield.lotIds.map((id) => found.find(({ lotId }) => lotId === id)?.status);
}

describe('the status of a lot', () => {
  it('matches ledgers worked out by hand', async () => {
    // 1: 1,500.00 billed and paid. 2: 1,500.00 owed, not late yet.
    await ledger(1, { bills: [[150_000, LAST_MONTH]], paid: 150_000 });
    await ledger(2, { bills: [[150_000, NEXT_WEEK]] });
    // 3: 500.00 of the late 1,500.00 is paid. 4: nothing of it is.
    await ledger(3, { bills: [[150_000, LAST_MONTH]], paid: 50_000 });
    await ledger(4, { bills: [[150_000, LAST_MONTH]] });
    // 5: never billed. 6: paid 2,000.00 for 1,500.00, so 500.00 is credit.
    await ledger(6, { bills: [[150_000, LAST_MONTH]], paid: 200_000 });
    // 7: the late bill is paid. A part of the next one is, and it is not late.
    await ledger(7, {
      bills: [
        [150_000, LAST_MONTH],
        [150_000, NEXT_WEEK],
      ],
      paid: 200_000,
    });

    expect(await statuses()).toEqual([
      'paid_up',
      'due',
      'partly_paid',
      'overdue',
      'no_bills',
      'paid_up',
      'due',
    ]);
  });

  it('is partly paid when one late bill is, whatever else is late', async () => {
    await ledger(1, {
      bills: [
        [150_000, LAST_MONTH],
        [150_000, THIS_WEEK],
      ],
      paid: 50_000,
    });
    // The first late bill is paid in full, so the money left nothing for the second.
    await ledger(2, {
      bills: [
        [150_000, LAST_MONTH],
        [150_000, THIS_WEEK],
      ],
      paid: 150_000,
    });

    expect((await statuses()).slice(0, 2)).toEqual(['partly_paid', 'overdue']);
  });

  it('is paid up with money paid ahead of the first bill', async () => {
    await ledger(1, { bills: [], paid: 150_000 });

    expect((await statuses())[0]).toBe('paid_up');
  });

  it('counts a reversed payment for nothing, and a refund that was not covered as owed', async () => {
    await runInHoa(database.db, greenfield.hoaId, async (data) => {
      await addCharge(data.tx, lot(1), { amount: 150_000, dueOn: LAST_MONTH });
      const paymentId = await addApprovedPayment(data.tx, lot(1), 150_000);
      await applyCredit(data);
      await reverse(data.tx, lot(1), { paymentId });

      const ahead = await addApprovedPayment(data.tx, lot(2), 150_000);
      await addRefund(data.tx, lot(2), 150_000);
      await reverse(data.tx, lot(2), { paymentId: ahead });
    });

    expect((await statuses()).slice(0, 2)).toEqual(['overdue', 'due']);
  });

  it('is overdue from the day after the due date, in the time zone of the HOA', async () => {
    await ledger(1, { bills: [[150_000, '2026-12-15']] });

    // Midnight in Manila is 4 PM the day before in UTC.
    expect((await statuses(new Date('2026-12-15T15:59:00Z')))[0]).toBe('due');
    expect((await statuses(new Date('2026-12-15T16:00:00Z')))[0]).toBe('overdue');
  });
});

describe('the dues view', () => {
  it('gives an admin the status of each lot on the published map', async () => {
    await publish(greenfield, ana.accountId);
    await ledger(2, { bills: [[150_000, LAST_MONTH]] });

    const { status, body } = await view(ana.cookie);

    expect(status).toBe(200);
    expect(body).toEqual({
      lots: greenfield.lotIds.map((lotId, index) => ({
        key: expect.any(String),
        lotId,
        status: index === 1 ? 'overdue' : 'no_bills',
      })),
    });
  });

  it('leaves out a lot that was removed after the map was published', async () => {
    await publish(greenfield, ana.accountId);
    const [first = 0, ...others] = greenfield.lotIds;
    await database.across((tx) => tx.delete(lots).where(eq(lots.id, first)));

    expect((await view(ana.cookie)).body).toMatchObject({
      lots: others.map((lotId) => ({ lotId })),
    });
  });

  it('is empty until a map is published', async () => {
    expect(await view(ana.cookie)).toMatchObject({ status: 200, body: { lots: [] } });
  });
});

describe('the panel of a lot', () => {
  it('shows the balance and the active members, and no more about them', async () => {
    const { hoaId } = greenfield;
    const { lotId } = lot(1);
    const { auth } = testApp;
    await signedInAs(database, auth, { name: 'Maria Lim', role: 'hoa_member', hoaId, lotId });
    const leo = await signedInAs(database, auth, {
      name: 'Leo Lim',
      role: 'hoa_member',
      hoaId,
      lotId,
    });
    const gone = await signedInAs(database, auth, {
      name: 'Joy Santos',
      role: 'hoa_member',
      hoaId,
      lotId,
    });
    await requestedBy(database, auth, { name: 'Ben Santos', hoaId, lotId });
    await signedInAs(database, auth, {
      name: 'Next Door',
      role: 'hoa_member',
      hoaId,
      lotId: lot(2).lotId,
    });
    await database.across(async (tx) => {
      await tx
        .update(memberships)
        .set({ residency: 'tenant' })
        .where(eq(memberships.accountId, leo.accountId));
      await tx
        .update(memberships)
        .set({ status: 'removed' })
        .where(eq(memberships.accountId, gone.accountId));
    });
    await ledger(1, { bills: [[150_000, LAST_MONTH]], paid: 50_000 });

    expect(await panel(ana.cookie, lotId)).toMatchObject({ status: 200 });
    expect((await panel(ana.cookie, lotId)).body).toEqual({
      balance: 100_000,
      currency: 'PHP',
      members: [
        { name: 'Leo Lim', residency: 'tenant' },
        { name: 'Maria Lim', residency: 'owner' },
      ],
    });
  });

  it('is not there for a lot the HOA does not have', async () => {
    const [theirs = 0] = riverside.lotIds;

    expect(await panel(ana.cookie, theirs)).toMatchObject(NOT_FOUND);
    expect(await panel(ana.cookie, 999_999)).toMatchObject(NOT_FOUND);
  });
});

describe('who does not get the dues view', () => {
  it('refuses members and guards, with no status and no names', async () => {
    await publish(greenfield, ana.accountId);
    const { hoaId } = greenfield;
    const { lotId } = lot(1);
    for (const person of [
      { name: 'Maria Lim', role: 'hoa_member' as const, hoaId, lotId },
      { name: 'Pedro Cruz', role: 'security' as const, hoaId },
    ]) {
      const { cookie } = await signedInAs(database, testApp.auth, person);
      for (const refusal of [await view(cookie), await panel(cookie, lotId)]) {
        expect(refusal.status).toBe(403);
        expect(refusal.body).toEqual({ code: 'not_allowed', message: expect.any(String) });
      }
    }
    expect((await testApp.send('GET', address())).status).toBe(401);
  });

  it('does not exist for an admin of another HOA', async () => {
    await publish(greenfield, ana.accountId);

    expect(await view(rico.cookie)).toMatchObject(NOT_FOUND);
    expect(await panel(rico.cookie, lot(1).lotId)).toMatchObject(NOT_FOUND);
    // Not even through the address of their own HOA.
    expect(await panel(rico.cookie, lot(1).lotId, riverside)).toMatchObject(NOT_FOUND);
  });
});
