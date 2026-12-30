import { asc, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHoa, signedInAs, type TestHoa } from '../../test/hoas.js';
import { addApprovedPayment, addCharge } from '../../test/payments.js';
import { startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { hoas, lots } from '../auth/auth.schema.js';
import { runInHoa } from '../auth/hoa-scope.js';
import { EmailNotSentError } from '../email/email-sender.js';
import { applyCredit } from './ledger.js';
import { charges, duesSettings, lotDuesOverrides } from './payments.schema.js';

const testDatabase = openTestDatabase();
const manila = (time: string): Date => new Date(`${time}+08:00`);

/** As if every HOA and lot was made in January 2027. */
const bornBefore = (): Promise<void> =>
  testDatabase.across(async (tx) => {
    await tx.update(hoas).set({ createdAt: manila('2027-01-10T09:00:00') });
    await tx.update(lots).set({ createdAt: manila('2027-01-10T09:00:00') });
  });

describe('the billing job', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let lotId: number;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    testApp.emails.comeBack();
    testApp.emails.sent.length = 0;
    testApp.logged.length = 0;
    greenfield = await createHoa(testDatabase, 'Greenfield Homes', ['Lot 3', 'Lot 12', 'Lot 30']);
    lotId = greenfield.lotIds[0] ?? 0;
    await bornBefore();
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  const runAt = (time: string): Promise<void> => testApp.runBilling(manila(time));

  const setUp = (
    settings: Partial<typeof duesSettings.$inferInsert> = {},
    { hoaId } = greenfield,
  ): Promise<unknown> =>
    testDatabase.across((tx) =>
      tx.insert(duesSettings).values({
        hoaId,
        monthlyAmount: 150_000,
        billedThrough: '2027-02-01',
        ...settings,
      }),
    );

  const bills = ({ hoaId } = greenfield) =>
    testDatabase.across((tx) =>
      tx
        .select({
          lot: lots.name,
          month: charges.month,
          amount: charges.amount,
          dueOn: charges.dueOn,
        })
        .from(charges)
        .innerJoin(lots, eq(lots.id, charges.lotId))
        .where(eq(charges.hoaId, hoaId))
        .orderBy(asc(charges.month), asc(lots.id)),
    );

  const withMember = (name: string, ofLot = lotId) =>
    signedInAs(testDatabase, testApp.auth, {
      name,
      role: 'hoa_member',
      hoaId: greenfield.hoaId,
      lotId: ofLot,
    });
  const withAdmin = (name: string) =>
    signedInAs(testDatabase, testApp.auth, {
      name,
      role: 'hoa_admin',
      hoaId: greenfield.hoaId,
    });

  const owe = (more: Partial<typeof charges.$inferInsert> = {}) =>
    testDatabase.across((tx) =>
      addCharge(
        tx,
        { hoaId: greenfield.hoaId, lotId },
        {
          kind: 'monthly_dues',
          month: '2027-03-01',
          description: null,
          amount: 150_000,
          dueOn: '2027-03-15',
          ...more,
        },
      ),
    );

  it('runs every hour', () => {
    expect(testApp.hourlyJobs.has('billing')).toBe(true);
  });

  describe('making monthly bills', () => {
    const MARCH = { month: '2027-03-01', amount: 150_000, dueOn: '2027-03-15' };

    it('bills every lot on the 1st in the HOA’s time zone, vacant ones too', async () => {
      await setUp();

      await runAt('2027-02-28T23:00:00');
      expect(await bills()).toEqual([]);

      await runAt('2027-03-01T00:00:00');
      expect(await bills()).toEqual([
        { lot: 'Lot 3', ...MARCH },
        { lot: 'Lot 12', ...MARCH },
        { lot: 'Lot 30', ...MARCH },
      ]);
    });

    it('goes by each HOA’s own time zone', async () => {
      await setUp();
      const newYork = await createHoa(testDatabase, 'Hudson Homes', ['Lot 1']);
      await bornBefore();
      await setUp({ timeZone: 'America/New_York' }, newYork);

      await runAt('2027-03-01T00:00:00');
      expect(await bills(newYork)).toEqual([]);
      expect(await bills()).toHaveLength(3);

      await testApp.runBilling(new Date('2027-03-01T05:00:00Z'));
      expect(await bills(newYork)).toHaveLength(1);
    });

    it('never bills a lot twice for a month, and fills in the lots that were missed', async () => {
      await setUp();
      // Left behind by a run that stopped halfway.
      await testDatabase.across((tx) =>
        tx.insert(charges).values({
          hoaId: greenfield.hoaId,
          lotId,
          kind: 'monthly_dues',
          ...MARCH,
          amount: 140_000,
        }),
      );

      await runAt('2027-03-01T01:00:00');
      await runAt('2027-03-01T02:00:00');
      // Started again for March by hand.
      await testDatabase.across((tx) =>
        tx.update(duesSettings).set({ billedThrough: '2027-02-01' }),
      );
      await runAt('2027-03-02T03:00:00');

      expect((await bills()).map(({ lot, amount }) => [lot, amount])).toEqual([
        ['Lot 3', 140_000],
        ['Lot 12', 150_000],
        ['Lot 30', 150_000],
      ]);
    });

    it('uses a custom amount from the month it starts until it is removed', async () => {
      await setUp();
      const custom = { hoaId: greenfield.hoaId, lotId: greenfield.lotIds[1] ?? 0 };
      await testDatabase.across((tx) =>
        tx.insert(lotDuesOverrides).values([
          { ...custom, monthlyAmount: 200_000, startsOn: '2027-04-01' },
          { ...custom, monthlyAmount: 250_000, startsOn: '2027-05-01' },
        ]),
      );

      await runAt('2027-03-01T00:00:00');
      await runAt('2027-04-01T00:00:00');
      await runAt('2027-05-01T00:00:00');
      await testDatabase.across((tx) => tx.delete(lotDuesOverrides));
      await runAt('2027-06-01T00:00:00');

      const all = await bills();
      const amountsOf = (name: string) =>
        all.filter(({ lot }) => lot === name).map(({ amount }) => amount);
      expect(amountsOf('Lot 12')).toEqual([150_000, 200_000, 250_000, 150_000]);
      expect(amountsOf('Lot 3')).toEqual([150_000, 150_000, 150_000, 150_000]);
    });

    it('bills late when it could not run on the 1st, but not for lots added since', async () => {
      await setUp();
      const [late] = await testDatabase.across((tx) =>
        tx
          .insert(lots)
          .values({
            hoaId: greenfield.hoaId,
            name: 'Lot 31',
            createdAt: manila('2027-04-02T00:30:00'),
          })
          .returning({ id: lots.id }),
      );
      expect(late).toBeDefined();

      await runAt('2027-04-03T10:00:00');

      const all = await bills();
      expect(all.map(({ month }) => month)).toEqual([
        ...Array.from({ length: 3 }, () => '2027-03-01'),
        ...Array.from({ length: 3 }, () => '2027-04-01'),
      ]);
      expect(all.some(({ lot }) => lot === 'Lot 31')).toBe(false);
    });

    it('pays a new bill from the lot’s credit first', async () => {
      await setUp();
      const ana = await withMember('Ana Reyes');
      const lot = { hoaId: greenfield.hoaId, lotId, accountId: ana.accountId };
      await testDatabase.across((tx) => addApprovedPayment(tx, lot, 300_000));

      await runAt('2027-03-01T00:00:00');

      const { body } = await testApp.send('GET', 'bills/own', { cookie: ana.cookie });
      expect(body).toMatchObject({
        balance: 0,
        credit: 150_000,
        items: [{ ...MARCH, paid: 150_000 }],
      });
    });

    it('makes none without an amount, and reminds the admins once that month', async () => {
      const maria = await withAdmin('Maria Lim');
      await setUp({ monthlyAmount: null });

      testApp.emails.goDown();
      await runAt('2027-03-01T00:00:00');
      testApp.emails.comeBack();
      await runAt('2027-03-01T01:00:00');
      await runAt('2027-03-01T02:00:00');

      expect(await bills()).toEqual([]);
      expect(testApp.emails.sentTo(maria.email)).toHaveLength(1);
      expect(testApp.emails.sent[0]).toMatchObject({
        subject: 'Greenfield Homes has no monthly dues amount yet',
      });
      expect(testApp.emails.sent[0]?.text).toContain('http://localhost:5173/dues/monthly');

      // Set on the 10th: the first bills are April's.
      const set = { cookie: maria.cookie, body: { monthlyAmount: '1500' } };
      await testApp.send('PATCH', 'dues-settings', set);
      await runAt('2027-03-10T12:00:00');
      expect(await bills()).toEqual([]);
    });

    it('does not bill the month that began when an admin sets the amount while it writes', async () => {
      const maria = await withAdmin('Maria Lim');
      await setUp({ monthlyAmount: null });
      vi.spyOn(testApp.emails, 'send').mockImplementationOnce(async () => {
        const set = { cookie: maria.cookie, body: { monthlyAmount: '1500' } };
        await testApp.send('PATCH', 'dues-settings', set);
        throw new EmailNotSentError();
      });

      await runAt('2027-03-01T00:00:00');
      await runAt('2027-03-01T01:00:00');
      expect(await bills()).toEqual([]);

      await runAt('2027-04-01T00:00:00');
      expect((await bills()).map(({ month }) => month)).toEqual(
        Array.from({ length: 3 }, () => '2027-04-01'),
      );
    });

    it('leaves a new HOA alone until its first 1st', async () => {
      await withAdmin('Maria Lim');

      await runAt('2027-01-20T09:00:00');
      expect(testApp.emails.sent).toHaveLength(0);

      await runAt('2027-02-01T09:00:00');
      expect(testApp.emails.sent).toHaveLength(1);
    });

    it('goes on with the other HOAs when one fails', async () => {
      await setUp({ timeZone: 'Not/AZone' });
      const westwood = await createHoa(testDatabase, 'Westwood HOA', ['Lot 1']);
      await bornBefore();
      await setUp({}, westwood);

      await runAt('2027-03-01T00:00:00');

      expect(await bills(westwood)).toHaveLength(1);
      expect(testApp.logged.join('\n')).toContain('monthly_bills_failed');
    });
  });

  describe('reminding of overdue bills', () => {
    beforeEach(async () => {
      // March is billed already, and nothing more is billed here.
      await setUp({ billedThrough: '2099-01-01' });
    });

    it('writes to every active member the day after the due date, and adds no penalty', async () => {
      const ana = await withMember('Ana Reyes');
      const ben = await withMember('Ben Santos');
      await withMember('Tess Garcia', greenfield.lotIds[1]);
      await owe();

      await runAt('2027-03-15T23:00:00');
      expect(testApp.emails.sent).toHaveLength(0);

      await runAt('2027-03-16T08:00:00');
      await runAt('2027-03-16T09:00:00');

      expect(testApp.emails.sent.map(({ to }) => to)).toEqual([ana.email, ben.email]);
      const [email] = testApp.emails.sent;
      expect(email?.subject).toBe('Lot 3 has a bill past the due date');
      expect(email?.text).toContain('- March 2027 dues: PHP 1,500.00, was due Mar 15, 2027');
      expect(email?.text).toContain('http://localhost:5173/bills');
      expect(await bills()).toHaveLength(1);
      const { body } = await testApp.send('GET', 'notifications', { cookie: ana.cookie });
      expect(body).toMatchObject({
        total: 1,
        items: [
          {
            kind: 'bills_overdue',
            bills: 1,
            amount: 150_000,
            currency: 'PHP',
            dueOn: '2027-03-15',
          },
        ],
      });
      expect(testApp.logged.join('\n')).not.toContain('@');
    });

    it('waits for the morning', async () => {
      await withMember('Ana Reyes');
      await owe();

      await runAt('2027-03-16T07:59:00');
      expect(testApp.emails.sent).toHaveLength(0);
    });

    it('writes again every 7 days, and at most 3 times', async () => {
      await withMember('Ana Reyes');
      await owe();
      const sentOn: string[] = [];

      for (let day = 16; day <= 75; day += 1) {
        const at = new Date(Date.UTC(2027, 2, day, 1));
        const before = testApp.emails.sent.length;
        await testApp.runBilling(at);
        if (testApp.emails.sent.length > before) {
          sentOn.push(at.toISOString().slice(0, 10));
        }
      }

      expect(sentOn).toEqual(['2027-03-16', '2027-03-23', '2027-03-30']);
    });

    it('says nothing about a bill that is paid, and only what is left of one paid in part', async () => {
      const ana = await withMember('Ana Reyes');
      const lot = { hoaId: greenfield.hoaId, lotId, accountId: ana.accountId };
      await owe();
      await owe({ kind: 'one_off', month: null, description: 'Road repair', amount: 50_000 });
      await testDatabase.across((tx) => addApprovedPayment(tx, lot, 160_000));
      await runInHoa(testDatabase.db, greenfield.hoaId, (data) => applyCredit(data));

      await runAt('2027-03-16T08:00:00');

      expect(testApp.emails.sent).toHaveLength(1);
      expect(testApp.emails.sent[0]?.text).toContain('- Road repair: PHP 400.00');
      expect(testApp.emails.sent[0]?.text).not.toContain('dues:');
    });

    it('tries again when the email service is down, and the bill is overdue all the same', async () => {
      const ana = await withMember('Ana Reyes');
      await owe({ dueOn: '2026-03-15', month: '2026-03-01' });
      testApp.emails.goDown();
      await runAt('2027-03-16T08:00:00');

      const { body } = await testApp.send('GET', 'bills/own', { cookie: ana.cookie });
      expect(body).toMatchObject({ items: [{ overdue: true }] });

      testApp.emails.comeBack();
      await runAt('2027-03-16T09:00:00');
      expect(testApp.emails.sentTo(ana.email)).toHaveLength(1);
      const told = await testApp.send('GET', 'notifications', { cookie: ana.cookie });
      expect(told.body).toMatchObject({ total: 1 });
      const [charge] = await testDatabase.across((tx) => tx.select().from(charges));
      expect(charge).toMatchObject({ remindersSent: 1, lastRemindedOn: '2027-03-16' });
    });

    it('waits while a lot has no members', async () => {
      await owe();
      await runAt('2027-03-16T08:00:00');

      const ana = await withMember('Ana Reyes');
      await runAt('2027-06-01T08:00:00');
      expect(testApp.emails.sentTo(ana.email)).toHaveLength(1);
    });
  });
});
