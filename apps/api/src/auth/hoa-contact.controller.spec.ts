import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { createHoa, requestedBy, signedInAs, type TestHoa } from '../../test/hoas.js';
import { signInCookie } from '../../test/accounts.js';
import { startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { auditEntries, memberships } from './auth.schema.js';

const testDatabase = openTestDatabase();
const OFFICE = {
  phone: '0917 555 0100',
  email: 'Office@example.com ',
  place: 'Clubhouse',
  weekdays: { open: '08:00', close: '17:00' },
  saturday: { open: '08:00', close: '12:00' },
  sunday: null,
};
const SAVED = { ...OFFICE, phone: '09175550100', email: 'office@example.com' };

/** The hoa-contact spec. */
describe('how to contact an HOA', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let riverside: TestHoa;
  let maria: string;
  let juan: string;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    greenfield = await createHoa(testDatabase, 'Greenfield Village', ['Lot 1']);
    riverside = await createHoa(testDatabase, 'Riverside Homes', ['Lot 1']);
    maria = await as('Maria Lim', 'hoa_admin');
    juan = await as('Juan Cruz', 'hoa_member');
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  const as = async (
    name: string,
    role: 'hoa_admin' | 'hoa_member' | 'security',
    { hoaId, lotIds }: TestHoa = greenfield,
  ) => {
    const lotId = role === 'hoa_member' ? lotIds[0] : undefined;
    const person = { name, role, hoaId, ...(lotId === undefined ? {} : { lotId }) };
    return (await signedInAs(testDatabase, testApp.auth, person)).cookie;
  };
  const get = async (cookie: string) => (await testApp.send('GET', 'hoa-contact', { cookie })).body;
  const save = (body: object = OFFICE, cookie = maria) =>
    testApp.send('PUT', 'hoa-contact', { cookie, body });

  it('is empty until an admin fills it in, and then everyone in the HOA has it', async () => {
    const guard = await as('Rico Santos', 'security');
    expect(await get(juan)).toEqual({ contact: null });

    expect((await save()).status).toBe(204);

    for (const cookie of [juan, guard, maria]) {
      expect(await get(cookie)).toEqual({ contact: SAVED });
    }
  });

  it('stays inside the HOA', async () => {
    await save();
    const liza = await as('Liza Tan', 'hoa_admin', riverside);
    expect(await get(liza)).toEqual({ contact: null });

    await save({ ...OFFICE, place: 'Gate house' }, liza);
    expect(await get(juan)).toEqual({ contact: SAVED });
  });

  it.each(['pending', 'rejected', 'expired'] as const)(
    'is there for someone whose request is %s',
    async (status) => {
      await save();
      const nena = await requestedBy(testDatabase, testApp.auth, {
        name: 'Nena Flores',
        hoaId: greenfield.hoaId,
        lotId: greenfield.lotIds[0],
      });
      await testDatabase.across((tx) =>
        tx.update(memberships).set({ status }).where(eq(memberships.id, nena.requestId)),
      );

      expect(await get(await signInCookie(testApp.auth, nena.email))).toEqual({ contact: SAVED });
    },
  );

  it('is changed as a whole, and can be emptied', async () => {
    await save();
    const nothing = { phone: '', email: '', place: '', weekdays: null, saturday: null };
    await save({ ...nothing, sunday: null });

    expect(await get(juan)).toEqual({
      contact: { ...nothing, phone: null, email: null, place: null, sunday: null },
    });
  });

  it('is only for admins to change', async () => {
    const guard = await as('Rico Santos', 'security');
    for (const cookie of [juan, guard]) {
      expect((await save(OFFICE, cookie)).status).toBe(403);
    }
    expect((await testApp.send('GET', 'hoa-contact')).status).toBe(401);
  });

  it.each([
    ['phone', { phone: 'call us' }],
    ['email', { email: 'office' }],
    ['place', { place: 'x'.repeat(201) }],
    ['saturday', { saturday: { open: '12:00', close: '08:00' } }],
  ])('says what is wrong with the %s', async (field, wrong) => {
    const { status, body } = await save({ ...OFFICE, ...wrong });

    expect(status).toBe(400);
    expect(body).toMatchObject({ fields: [{ field }] });
    expect(await get(juan)).toEqual({ contact: null });
  });

  it('is in the audit trail, without what it says', async () => {
    await save();

    const entries = await testDatabase.across((tx) => tx.select().from(auditEntries));
    expect(entries).toMatchObject([{ action: 'contact_details_changed', details: {} }]);
    expect(JSON.stringify(entries)).not.toContain('0917');
  });
});
