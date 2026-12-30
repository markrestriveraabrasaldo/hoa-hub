import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createAccount, signInCookie } from '../../test/accounts.js';
import { createHoa, requestedBy, signedInAs, type TestHoa } from '../../test/hoas.js';
import { addApprovedPayment, addCharge } from '../../test/payments.js';
import { type Answer, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { auditEntries, memberships } from '../auth/auth.schema.js';
import { HoaData } from '../auth/hoa-scope.js';
import { dayIn, daysBefore, monthAfter, monthOf } from './hoa-calendar.js';
import { applyCredit } from './ledger.js';
import { PAYMENT_AUDIT_ACTIONS } from './payment-audit.js';
import { charges, duesSettings, lotDuesOverrides } from './payments.schema.js';

interface Person {
  readonly accountId: number;
  readonly email: string;
  readonly cookie: string;
}

const testDatabase = openTestDatabase();
const DEFAULTS = {
  monthlyAmount: null,
  currency: 'PHP',
  partialPaymentsAllowed: true,
  paymentDetails: null,
};
const BAD_AMOUNTS = ['0', '-1500', '1500.005', 'a lot', '10000000.01', '', 1500, null];
const problems = z.object({ fields: z.array(z.object({ field: z.string() })) });

const thisMonth = monthOf(dayIn('Asia/Manila', new Date()));
const nextMonth = monthAfter(thisMonth);

/** A day that many days from now, where the HOA is. */
const at = (days: number) => daysBefore(dayIn('Asia/Manila', new Date()), -days);

const audited = () =>
  testDatabase.across((tx) =>
    tx
      .select({
        hoaId: auditEntries.hoaId,
        actor: auditEntries.actorAccountId,
        action: auditEntries.action,
        targetType: auditEntries.targetType,
        targetId: auditEntries.targetId,
        details: auditEntries.details,
      })
      .from(auditEntries)
      .orderBy(auditEntries.id),
  );

const count = (table: typeof charges | typeof lotDuesOverrides): Promise<number> =>
  testDatabase.across((tx) => tx.$count(table));

const amountsPath = (lotId: number): string => `lots/${String(lotId)}/monthly-amounts`;

describe('billing', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let westwood: TestHoa;
  let maria: Person;
  let ana: Person;
  let guard: Person;
  let liza: Person;
  let sam: { readonly cookie: string };
  let lot5: number;
  let lot6: number;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    greenfield = await createHoa(testDatabase, 'Greenfield Homes', ['Lot 5', 'Lot 6', 'Lot 14']);
    westwood = await createHoa(testDatabase, 'Westwood HOA', ['Lot 5']);
    [lot5, lot6] = [greenfield.lotIds[0] ?? 0, greenfield.lotIds[1] ?? 0];
    const { hoaId } = greenfield;
    const as = (person: Parameters<typeof signedInAs>[2]): Promise<Person> =>
      signedInAs(testDatabase, testApp.auth, person);
    maria = await as({ name: 'Maria Lim', role: 'hoa_admin', hoaId });
    ana = await as({ name: 'Ana Reyes', role: 'hoa_member', hoaId, lotId: lot5 });
    guard = await as({ name: 'Rico Santos', role: 'security', hoaId });
    liza = await as({ name: 'Liza Tan', role: 'hoa_admin', hoaId: westwood.hoaId });
    const owner = await createAccount(testApp.auth, testDatabase.db, 'Sam Navarro', {
      productOwner: true,
    });
    sam = { cookie: await signInCookie(testApp.auth, owner.email) };
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  const get = (path: string, { cookie }: { cookie: string }): Promise<Answer> =>
    testApp.send('GET', path, { cookie });
  const send = (
    method: 'POST' | 'PATCH' | 'PUT' | 'DELETE',
    path: string,
    { cookie }: { cookie: string },
    body?: object,
  ): Promise<Answer> =>
    testApp.send(method, path, { cookie, ...(body === undefined ? {} : { body }) });

  /** Asks as everyone who may not, and expects a refusal. */
  async function refusedForOthers(ask: (who: { cookie: string }) => Promise<Answer>) {
    for (const who of [ana, guard, sam]) {
      expect((await ask(who)).status).toBe(403);
    }
  }

  describe('the dues settings', () => {
    it('start empty, with partial payments on, and are changed one at a time', async () => {
      expect((await get('dues-settings', maria)).body).toEqual(DEFAULTS);

      const changed = await send('PATCH', 'dues-settings', maria, { monthlyAmount: '1500.00' });

      expect(changed.status).toBe(200);
      expect(changed.body).toEqual({ ...DEFAULTS, monthlyAmount: 150_000 });
      await send('PATCH', 'dues-settings', maria, { paymentDetails: '  Cash: at the office ' });
      await send('PATCH', 'dues-settings', maria, { partialPaymentsAllowed: false });
      await send('PATCH', 'dues-settings', maria, { currency: 'usd' });
      expect((await get('dues-settings', maria)).body).toEqual({
        monthlyAmount: 150_000,
        currency: 'USD',
        partialPaymentsAllowed: false,
        paymentDetails: 'Cash: at the office',
      });
      expect((await get('dues-settings', liza)).body).toEqual(DEFAULTS);
    });

    it('are in the audit trail with the admin and the old and new amounts', async () => {
      await send('PATCH', 'dues-settings', maria, { monthlyAmount: '1500' });
      await send('PATCH', 'dues-settings', maria, {
        monthlyAmount: '1800',
        partialPaymentsAllowed: false,
        paymentDetails: 'Made-up account of Maria Lim',
      });
      // Nothing changes, so nothing is recorded.
      await send('PATCH', 'dues-settings', maria, { monthlyAmount: '1800.00' });

      const about = {
        hoaId: greenfield.hoaId,
        actor: maria.accountId,
        targetType: 'hoa',
        targetId: greenfield.hoaId,
      };
      const entries = await audited();
      expect(entries).toEqual([
        {
          ...about,
          action: PAYMENT_AUDIT_ACTIONS.duesAmountChanged,
          details: { from: null, to: 150_000, currency: 'PHP' },
        },
        {
          ...about,
          action: PAYMENT_AUDIT_ACTIONS.duesAmountChanged,
          details: { from: 150_000, to: 180_000, currency: 'PHP' },
        },
        {
          ...about,
          action: PAYMENT_AUDIT_ACTIONS.partialPaymentsChanged,
          details: { to: false },
        },
        { ...about, action: PAYMENT_AUDIT_ACTIONS.paymentDetailsChanged, details: {} },
      ]);
      expect((await get('audit-trail', maria)).body).toMatchObject({
        items: [{ actorName: 'Maria Lim' }, {}, {}, { details: { to: 150_000 }, residency: null }],
      });
    });

    it.each(BAD_AMOUNTS)('refuse the amount %j and stay as they are', async (monthlyAmount) => {
      const { status, body } = await send('PATCH', 'dues-settings', maria, { monthlyAmount });

      expect(status).toBe(400);
      expect(problems.parse(body).fields[0]?.field).toBe('monthlyAmount');
      expect((await get('dues-settings', maria)).body).toEqual(DEFAULTS);
    });

    it.each(['peso', 'JPY', 'ZZZ'])('refuse the currency %s', async (currency) => {
      expect((await send('PATCH', 'dues-settings', maria, { currency })).status).toBe(400);
    });

    it('are only for the admins of the HOA', async () => {
      await refusedForOthers((who) => get('dues-settings', who));
      await refusedForOthers((who) =>
        send('PATCH', 'dues-settings', who, { monthlyAmount: '1', partialPaymentsAllowed: false }),
      );
      // Naming another HOA is refused, and a change lands in the admin's own HOA.
      const change = { monthlyAmount: '1', hoaId: greenfield.hoaId };
      expect((await send('PATCH', 'dues-settings', liza, change)).status).toBe(400);
      expect(
        (await send('PATCH', `hoas/${String(greenfield.hoaId)}/dues-settings`, liza, change))
          .status,
      ).toBe(404);
      expect((await get('dues-settings', maria)).body).toEqual(DEFAULTS);
    });

    it('leave the bills that exist alone', async () => {
      await testDatabase.across((tx) =>
        addCharge(
          tx,
          { hoaId: greenfield.hoaId, lotId: lot5 },
          { amount: 150_000, dueOn: '2026-12-15' },
        ),
      );

      await send('PATCH', 'dues-settings', maria, { monthlyAmount: '1800' });

      expect((await get('bills/own', ana)).body).toMatchObject({ balance: 150_000 });
    });

    it('start billing on the next 1st, not for the month that has begun', async () => {
      // As if the job had not run since long ago.
      await testDatabase.across((tx) =>
        tx.insert(duesSettings).values({ hoaId: greenfield.hoaId, billedThrough: '2026-01-01' }),
      );

      await send('PATCH', 'dues-settings', maria, { monthlyAmount: '1500' });

      const [settings] = await testDatabase.across((tx) =>
        tx.select().from(duesSettings).where(eq(duesSettings.hoaId, greenfield.hoaId)),
      );
      expect(settings?.billedThrough).toBe(thisMonth);
    });
  });

  describe('a custom amount for one lot', () => {
    const custom = { monthlyAmount: '2000.00', startsOn: nextMonth.slice(0, 7) };

    it('is set from a month on, replaced and removed, and recorded each time', async () => {
      expect((await send('PUT', amountsPath(lot5), maria, custom)).status).toBe(204);
      expect((await get(amountsPath(lot5), maria)).body).toEqual([
        { monthlyAmount: 200_000, startsOn: nextMonth },
      ]);
      expect((await get(amountsPath(lot6), maria)).body).toEqual([]);

      // One that starts earlier takes the place of the later one.
      const sooner = { monthlyAmount: '1800', startsOn: thisMonth.slice(0, 7) };
      await send('PUT', amountsPath(lot5), maria, sooner);
      expect((await get(amountsPath(lot5), maria)).body).toEqual([
        { monthlyAmount: 180_000, startsOn: thisMonth },
      ]);

      expect((await send('DELETE', amountsPath(lot5), maria)).status).toBe(204);
      expect((await send('DELETE', amountsPath(lot5), maria)).status).toBe(204);
      expect((await get(amountsPath(lot5), maria)).body).toEqual([]);

      const about = { actor: maria.accountId, targetType: 'lot', targetId: lot5 };
      expect(await audited()).toMatchObject([
        {
          ...about,
          action: PAYMENT_AUDIT_ACTIONS.lotAmountSet,
          details: { to: 200_000, currency: 'PHP', startsOn: nextMonth },
        },
        { ...about, action: PAYMENT_AUDIT_ACTIONS.lotAmountSet, details: { to: 180_000 } },
        { ...about, action: PAYMENT_AUDIT_ACTIONS.lotAmountRemoved, details: {} },
      ]);
      expect((await get('audit-trail', maria)).body).toMatchObject({
        items: [{ lotName: 'Lot 5', personName: null }, {}, {}],
      });
    });

    it.each([
      [{ ...custom, startsOn: '2020-01' }, 'startsOn'],
      [{ ...custom, startsOn: '2027-13' }, 'startsOn'],
      [{ ...custom, startsOn: undefined }, 'startsOn'],
      [{ ...custom, monthlyAmount: '0' }, 'monthlyAmount'],
    ])('is refused when it is %j', async (body, field) => {
      const answer = await send('PUT', amountsPath(lot5), maria, body);

      expect(answer.status).toBe(400);
      expect(problems.parse(answer.body).fields[0]?.field).toBe(field);
      expect(await count(lotDuesOverrides)).toBe(0);
    });

    it("cannot be set for another HOA's lot, by a member or by a guard", async () => {
      const theirs = amountsPath(westwood.lotIds[0] ?? 0);
      expect((await send('PUT', theirs, maria, custom)).status).toBe(404);
      expect((await get(theirs, maria)).status).toBe(404);
      expect((await send('DELETE', theirs, maria)).status).toBe(404);
      await refusedForOthers((who) => send('PUT', amountsPath(lot5), who, custom));
      await refusedForOthers((who) => send('DELETE', amountsPath(lot5), who));
      expect(await count(lotDuesOverrides)).toBe(0);
    });
  });

  describe('a one-off charge', () => {
    const repair = {
      lotId: null,
      description: 'Road repair',
      amount: '3000.00',
      dueOn: '2027-04-30',
    };

    it('is added to every lot of the HOA, and only there', async () => {
      const { status, body } = await send('POST', 'charges', maria, repair);

      expect({ status, body }).toEqual({ status: 201, body: { lots: 3 } });
      expect((await get('bills/own', ana)).body).toMatchObject({
        balance: 300_000,
        items: [
          {
            kind: 'one_off',
            description: 'Road repair',
            amount: 300_000,
            paid: 0,
            dueOn: '2027-04-30',
          },
        ],
      });
      expect((await get('lot-balances', liza)).body).toMatchObject({ items: [{ balance: 0 }] });
      expect(await audited()).toMatchObject([
        {
          action: PAYMENT_AUDIT_ACTIONS.chargeAdded,
          targetType: 'hoa',
          details: { amount: 300_000, currency: 'PHP', dueOn: '2027-04-30' },
        },
      ]);
    });

    it('is added to one lot, and recorded in the audit trail', async () => {
      const penalty = {
        ...repair,
        lotId: lot6,
        description: 'Late payment penalty',
        amount: '200',
      };

      expect((await send('POST', 'charges', maria, penalty)).body).toEqual({ lots: 1 });

      expect((await get('lot-balances', maria)).body).toMatchObject({
        total: 3,
        items: [
          { name: 'Lot 5', balance: 0 },
          { name: 'Lot 6', balance: 20_000 },
          { name: 'Lot 14', balance: 0 },
        ],
      });
      const entries = await audited();
      expect(entries).toMatchObject([
        { actor: maria.accountId, targetType: 'lot', targetId: lot6 },
      ]);
      // Free text may name someone, and an entry can never be erased.
      expect(JSON.stringify(entries)).not.toContain('penalty');
    });

    it('uses the credit of a lot first', async () => {
      await testDatabase.across((tx) =>
        addApprovedPayment(
          tx,
          { hoaId: greenfield.hoaId, lotId: lot5, accountId: ana.accountId },
          500_000,
        ),
      );

      await send('POST', 'charges', maria, repair);

      expect((await get('bills/own', ana)).body).toMatchObject({
        balance: 0,
        credit: 200_000,
        items: [{ amount: 300_000, paid: 300_000, overdue: false }],
      });
    });

    it.each<[object, string]>([
      [{ description: '   ' }, 'description'],
      [{ description: undefined }, 'description'],
      [{ description: 'x'.repeat(201) }, 'description'],
      [{ dueOn: '2027-02-30' }, 'dueOn'],
      ...BAD_AMOUNTS.map((amount) => [{ amount }, 'amount'] satisfies [object, string]),
    ])('is refused with %j', async (wrong, field) => {
      const { status, body } = await send('POST', 'charges', maria, { ...repair, ...wrong });

      expect(status).toBe(400);
      expect(problems.parse(body).fields[0]?.field).toBe(field);
      expect(await count(charges)).toBe(0);
    });

    it("cannot be added by a member or a guard, or to another HOA's lot", async () => {
      await refusedForOthers((who) => send('POST', 'charges', who, { ...repair, lotId: lot5 }));
      const theirs = { ...repair, lotId: westwood.lotIds[0] ?? 0 };
      expect((await send('POST', 'charges', maria, theirs)).status).toBe(404);
      expect(await count(charges)).toBe(0);
      expect(await audited()).toEqual([]);
    });
  });

  describe('the bills of a lot', () => {
    it('show what is owed, what is overdue and what is paid, latest first', async () => {
      const lot = { hoaId: greenfield.hoaId, lotId: lot5, accountId: ana.accountId };
      await testDatabase.across(async (tx) => {
        for (const dueOn of ['2020-01-15', '2020-02-15', '2099-01-15']) {
          await addCharge(tx, lot, { amount: 150_000, dueOn });
        }
        await addApprovedPayment(tx, lot, 200_000);
      });
      // Any new charge applies the credit.
      const fee = { lotId: lot5, description: 'Fee', amount: '1', dueOn: '2099-02-01' };
      await send('POST', 'charges', maria, fee);

      const { status, body } = await get('bills/own', ana);

      expect(status).toBe(200);
      expect(body).toMatchObject({
        lot: { id: lot5, name: 'Lot 5' },
        currency: 'PHP',
        balance: 250_100,
        credit: 0,
        total: 4,
        items: [
          { dueOn: '2099-02-01', paid: 0, overdue: false },
          { dueOn: '2099-01-15', paid: 0, overdue: false },
          { dueOn: '2020-02-15', paid: 50_000, overdue: true },
          { dueOn: '2020-01-15', paid: 150_000, overdue: false },
        ],
      });
      const { body: asAdmin } = await get(`lots/${String(lot5)}/bills`, maria);
      expect(body).toEqual({ ...z.object({}).loose().parse(asAdmin), toPay: expect.any(Object) });
      expect((await get(`lots/${String(lot5)}/bills`, ana)).body).toEqual(asAdmin);
      expect((await get('bills/own?page=2&pageSize=3', ana)).body).toMatchObject({
        items: [{ dueOn: '2020-01-15' }],
      });
    });

    it('stay with the lot when its members change', async () => {
      const lot = { hoaId: greenfield.hoaId, lotId: lot5 };
      await testDatabase.across(async (tx) => {
        await addCharge(tx, lot, { amount: 450_000, dueOn: '2026-12-15' });
        await tx
          .update(memberships)
          .set({ status: 'removed' })
          .where(eq(memberships.accountId, ana.accountId));
      });
      const ben = await signedInAs(testDatabase, testApp.auth, {
        name: 'Ben Santos',
        role: 'hoa_member',
        ...lot,
      });

      expect((await get('bills/own', ben)).body).toMatchObject({ balance: 450_000, total: 1 });
      expect((await get('bills/own', ana)).status).toBe(401);
    });

    it('do not exist for a member of another lot or an admin of another HOA', async () => {
      const nobodys = await get('lots/999999/bills', ana);
      expect(nobodys.status).toBe(404);
      expect(await get(`lots/${String(lot6)}/bills`, ana)).toMatchObject({
        status: 404,
        body: nobodys.body,
      });
      expect((await get(`lots/${String(lot5)}/bills`, liza)).status).toBe(404);
      expect((await get('lot-balances', ana)).status).toBe(403);
    });

    it('are refused to a guard and to someone still waiting for approval', async () => {
      const ben = await requestedBy(testDatabase, testApp.auth, {
        name: 'Ben Santos',
        hoaId: greenfield.hoaId,
        lotId: lot5,
      });
      const waiting = { cookie: await signInCookie(testApp.auth, ben.email) };

      for (const who of [guard, waiting]) {
        for (const path of ['bills/own', `lots/${String(lot5)}/bills`, 'lot-balances']) {
          expect((await get(path, who)).status).toBe(403);
        }
      }
      // An admin has no lot of their own.
      expect((await get('bills/own', maria)).status).toBe(403);
    });

    it('are searched by lot name, in the order a person would list them', async () => {
      expect((await get('lot-balances?search=14', maria)).body).toMatchObject({
        total: 1,
        items: [{ name: 'Lot 14', balance: 0, credit: 0, currency: 'PHP' }],
      });
    });
  });

  describe('what all lots owe together', () => {
    let lot14: number;
    const TOTALS = 'lot-balances/totals';

    beforeEach(async () => {
      lot14 = greenfield.lotIds[2] ?? 0;
      await testDatabase.across(async (tx) => {
        const { hoaId } = greenfield;
        await addCharge(tx, { hoaId, lotId: lot5 }, { amount: 150_000, dueOn: at(-16) });
        await addCharge(tx, { hoaId, lotId: lot5 }, { amount: 50_000, dueOn: at(10) });
        await addCharge(tx, { hoaId, lotId: lot6 }, { amount: 50_000, dueOn: at(5) });
        await addCharge(tx, { hoaId, lotId: lot14 }, { amount: 300_000, dueOn: at(-46) });
        await addCharge(tx, { hoaId, lotId: lot14 }, { amount: 10_000, dueOn: at(-16) });
      });
    });

    it('is split into what is late and what is not, and adds up', async () => {
      expect((await get(TOTALS, maria)).body).toEqual({
        currency: 'PHP',
        lots: 3,
        overdue: { amount: 460_000, lots: 2 },
        notDue: { amount: 100_000, lots: 2 },
      });
    });

    it('takes off what was paid, and is not late on the day it is due', async () => {
      await testDatabase.across(async (tx) => {
        const { hoaId } = greenfield;
        const owner = { hoaId, lotId: lot14, accountId: maria.accountId };
        await addApprovedPayment(tx, owner, 310_000);
        await addCharge(tx, { hoaId, lotId: lot14 }, { amount: 5_000, dueOn: at(0) });
        await applyCredit(new HoaData(tx, hoaId));
      });

      expect((await get(TOTALS, maria)).body).toMatchObject({
        overdue: { amount: 150_000, lots: 1 },
        notDue: { amount: 105_000, lots: 3 },
      });
    });

    it('is only for the admins, about their own HOA', async () => {
      await refusedForOthers((who) => get(TOTALS, who));
      expect((await get(TOTALS, liza)).body).toMatchObject({
        overdue: { amount: 0, lots: 0 },
        notDue: { amount: 0, lots: 0 },
      });
    });

    it('leads to the late lots, the longest overdue first', async () => {
      const { body } = await get('lot-balances?owes=overdue', maria);

      expect(body).toMatchObject({
        total: 2,
        items: [
          { name: 'Lot 14', overdue: 310_000, overdueSince: at(-46), nextDueOn: null },
          {
            name: 'Lot 5',
            balance: 200_000,
            overdue: 150_000,
            overdueSince: at(-16),
            nextDueOn: at(10),
          },
        ],
      });
      expect((await get('lot-balances?owes=overdue&search=14', maria)).body).toMatchObject({
        total: 1,
        items: [{ name: 'Lot 14' }],
      });
      expect((await get('lot-balances?owes=overdue&pageSize=1&page=2', maria)).body).toMatchObject({
        total: 2,
        items: [{ name: 'Lot 5' }],
      });
    });

    it('leads to the lots with something not due yet, the soonest first', async () => {
      expect((await get('lot-balances?owes=not_due', maria)).body).toMatchObject({
        total: 2,
        items: [
          { name: 'Lot 6', nextDueOn: at(5) },
          { name: 'Lot 5', nextDueOn: at(10) },
        ],
      });
      expect((await get('lot-balances?owes=nothing', maria)).status).toBe(400);
    });
  });
});
