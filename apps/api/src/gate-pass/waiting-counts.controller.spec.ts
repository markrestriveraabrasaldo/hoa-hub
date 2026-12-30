import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHoa, requestedBy, signedInAs, type TestHoa } from '../../test/hoas.js';
import { startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { payments, refundRequests } from '../payments/payments.schema.js';
import { passes } from './gate-pass.schema.js';

interface Person {
  readonly accountId: number;
  readonly cookie: string;
}

const HOUR = 60 * 60 * 1000;
const testDatabase = openTestDatabase();
const codes = (name: string) => ({ codeSeed: name, linkTokenHash: name, backupCodeHash: name });

/** The what-to-do-next spec, "Numbers in the menu of an HOA Admin". */
describe('what waits for an admin', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let maria: Person;
  let liza: Person;
  let juan: Person;
  let guard: Person;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    greenfield = await createHoa(testDatabase, 'Greenfield Village', ['Lot 1']);
    const riverside = await createHoa(testDatabase, 'Riverside Homes', ['Lot 1']);
    const { hoaId } = greenfield;
    const as = (person: Parameters<typeof signedInAs>[2]): Promise<Person> =>
      signedInAs(testDatabase, testApp.auth, person);
    maria = await as({ name: 'Maria Lim', role: 'hoa_admin', hoaId });
    liza = await as({ name: 'Liza Tan', role: 'hoa_admin', hoaId: riverside.hoaId });
    juan = await as({
      name: 'Juan Cruz',
      role: 'hoa_member',
      hoaId,
      lotId: greenfield.lotIds[0] ?? 0,
    });
    guard = await as({ name: 'Rico Santos', role: 'security', hoaId });
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  const counts = ({ cookie }: Person) => testApp.send('GET', 'waiting-counts', { cookie });

  it('is nothing at first', async () => {
    expect((await counts(maria)).body).toEqual({ requests: 0, payments: 0, passes: 0 });
  });

  it('counts what an admin can still decide, in their own HOA only', async () => {
    const { hoaId } = greenfield;
    const lotId = greenfield.lotIds[0] ?? 0;
    const mine = { hoaId, lotId };
    await requestedBy(testDatabase, testApp.auth, { name: 'Nena Flores', ...mine });
    const payment = {
      ...mine,
      submittedByAccountId: juan.accountId,
      amountClaimed: 150_000,
      paidOn: '2026-12-01',
      method: 'gcash' as const,
    };
    const pass = {
      ...mine,
      createdByAccountId: juan.accountId,
      visitorName: 'BuildRight crew',
      type: 'construction' as const,
      status: 'waiting_approval' as const,
      endsAt: new Date(Date.now() + 9 * HOUR),
      people: 4,
      multiDay: false,
    };
    await testDatabase.across(async (tx) => {
      await tx.insert(payments).values([
        { ...payment, submissionKey: crypto.randomUUID() },
        { ...payment, submissionKey: crypto.randomUUID() },
        { ...payment, submissionKey: crypto.randomUUID(), status: 'cancelled' },
      ]);
      await tx.insert(refundRequests).values({ ...mine, requestedByAccountId: juan.accountId });
      await tx.insert(passes).values([
        { ...pass, ...codes('one'), startsAt: new Date(Date.now() + HOUR) },
        // It started without an answer, so nobody can approve it any more.
        { ...pass, ...codes('two'), startsAt: new Date(Date.now() - HOUR) },
      ]);
    });

    expect((await counts(maria)).body).toEqual({ requests: 1, payments: 3, passes: 1 });
    expect((await counts(liza)).body).toEqual({ requests: 0, payments: 0, passes: 0 });
  });

  it('is not for members and guards', async () => {
    expect((await counts(juan)).status).toBe(403);
    expect((await counts(guard)).status).toBe(403);
  });
});
