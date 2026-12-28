import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { TEST_PASSWORD } from '../../test/accounts.js';
import { createHoa, signedInAs, type TestHoa } from '../../test/hoas.js';
import { startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { memberships } from '../auth/auth.schema.js';
import { passes, visits } from './gate-pass.schema.js';

interface Person {
  readonly accountId: number;
  readonly email: string;
  readonly cookie: string;
}

const HOUR = 60 * 60 * 1000;

const testDatabase = openTestDatabase();

/** This long from now, as a clock in Manila shows it. */
const inManila = (fromNow: number): string =>
  new Date(Date.now() + fromNow + 8 * HOUR).toISOString().slice(0, 16);
const statusesOf = async ({ accountId }: Person) => {
  const found = await testDatabase.across((tx) =>
    tx
      .select({ status: passes.status })
      .from(passes)
      .where(eq(passes.createdByAccountId, accountId))
      .orderBy(passes.id),
  );
  return found.map(({ status }) => status);
};

/** The passes spec, "Removed members' passes". */
describe('the passes of someone who is removed', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let lot14: number;
  let juan: Person;
  let anna: Person;
  let maria: Person;
  /** In another HOA. */
  let pedro: Person;
  let elsewhere: number;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    greenfield = await createHoa(testDatabase, 'Greenfield Village', ['Lot 14']);
    [lot14 = 0] = greenfield.lotIds;
    const { hoaId } = greenfield;
    juan = await signIn({ name: 'Juan Cruz', role: 'hoa_member', hoaId, lotId: lot14 });
    anna = await signIn({ name: 'Anna Cruz', role: 'hoa_member', hoaId, lotId: lot14 });
    maria = await signIn({ name: 'Maria Lim', role: 'hoa_admin', hoaId });
    const riverside = await createHoa(testDatabase, 'Riverside Homes', ['Lot 1']);
    [elsewhere = 0] = riverside.lotIds;
    pedro = await signIn({
      name: 'Pedro Reyes',
      role: 'hoa_member',
      hoaId: riverside.hoaId,
      lotId: elsewhere,
    });
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  const signIn = (person: Parameters<typeof signedInAs>[2]): Promise<Person> =>
    signedInAs(testDatabase, testApp.auth, person);
  const create = ({ cookie }: Person, type = 'guest', lotId = lot14) =>
    testApp.send('POST', `lots/${String(lotId)}/passes`, {
      cookie,
      body: {
        visitorName: 'Ana Cruz',
        type,
        people: 1,
        multiDay: false,
        startsAt: inManila(HOUR),
        endsAt: inManila(2 * HOUR),
      },
    });
  const newPass = async (person: Person, type?: string): Promise<number> =>
    z.object({ id: z.number() }).parse((await create(person, type)).body).id;
  const remove = async ({ accountId }: Person, { cookie } = maria) => {
    const [place] = await testDatabase.across((tx) =>
      tx
        .select({ id: memberships.id })
        .from(memberships)
        .where(and(eq(memberships.accountId, accountId), eq(memberships.status, 'active'))),
    );
    return testApp.send('POST', `members/${String(place?.id)}/remove`, { cookie });
  };

  it('cancels those that wait or are valid, and none of anyone else', async () => {
    const passId = await newPass(juan);
    await newPass(juan, 'construction');
    await newPass(anna);
    expect((await create(pedro, 'guest', elsewhere)).status).toBe(201);

    expect((await remove(juan)).status).toBe(204);
    expect(await statusesOf(juan)).toEqual(['cancelled', 'cancelled']);
    expect(await statusesOf(anna)).toEqual(['active']);
    expect(await statusesOf(pedro)).toEqual(['active']);
    // The others in the lot see why the visitor can't come in.
    expect(
      (await testApp.send('GET', `passes/${String(passId)}`, { cookie: anna.cookie })).body,
    ).toMatchObject({ status: 'cancelled' });
  });

  it('leaves a visitor who is inside, and what was over already', async () => {
    const inside = await newPass(juan);
    const rejected = await newPass(juan, 'construction');
    await testDatabase.across(async (tx) => {
      await tx
        .insert(visits)
        .values({ hoaId: greenfield.hoaId, passId: inside, day: '2026-12-29', status: 'in' });
      await tx
        .update(passes)
        .set({ status: 'rejected', rejectionReason: 'No permit yet' })
        .where(eq(passes.id, rejected));
    });

    expect((await remove(juan)).status).toBe(204);
    expect(await statusesOf(juan)).toEqual(['active', 'rejected']);
  });

  it('cancels those of an admin who is removed too', async () => {
    const rosa = await signIn({
      name: 'Rosa Garcia',
      role: 'hoa_admin',
      hoaId: greenfield.hoaId,
    });
    await newPass(rosa);

    expect((await remove(rosa)).status).toBe(204);
    expect(await statusesOf(rosa)).toEqual(['cancelled']);
  });

  it('leaves the passes of a member who is locked out after wrong passwords', async () => {
    await newPass(juan);
    const signInWith = (password: string) =>
      testApp.send('POST', 'auth/sign-in', { body: { email: juan.email, password } });
    for (let tries = 0; tries < 5; tries += 1) {
      await signInWith('not-the-password');
    }

    expect((await signInWith(TEST_PASSWORD)).status).toBeGreaterThanOrEqual(400);
    expect(await statusesOf(juan)).toEqual(['active']);
  });

  it('keeps no pass that was made at the moment of the removal', async () => {
    const [made, removed] = await Promise.all([create(juan), remove(juan)]);

    expect(removed.status).toBe(204);
    expect(await statusesOf(juan)).toEqual(made.status === 201 ? ['cancelled'] : []);
  });
});
