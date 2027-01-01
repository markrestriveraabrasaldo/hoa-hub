import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHoa, signedInAs, type TestHoa } from '../../test/hoas.js';
import { type Answer, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { runInHoa } from './hoa-scope.js';
import { lotForSignUp } from './lots.service.js';

const testDatabase = openTestDatabase();

function namesIn({ body }: Answer): unknown[] {
  if (typeof body === 'object' && body !== null && 'items' in body && Array.isArray(body.items)) {
    return body.items.map((item: { name: unknown }) => item.name);
  }
  throw new Error('The answer holds no list.');
}

function pick(hoa: TestHoa, lotId: number | undefined) {
  return runInHoa(testDatabase.db, hoa.hoaId, (data) => lotForSignUp(data, lotId ?? 0));
}

describe('the lot list', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let westwood: TestHoa;
  let cookie: string;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    greenfield = await createHoa(testDatabase, 'Greenfield Homes', ['Lot 14', 'Lot 2', 'Lot 12']);
    westwood = await createHoa(testDatabase, 'Westwood HOA', ['Lot 12', 'Lot 120']);
    ({ cookie } = await signedInAs(testDatabase, testApp.auth, {
      name: 'Maria Lim',
      role: 'hoa_admin',
      hoaId: greenfield.hoaId,
    }));
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  function list(query = ''): Promise<Answer> {
    return testApp.send('GET', `lots${query}`, { cookie });
  }

  function add(name: string): Promise<Answer> {
    return testApp.send('POST', 'lots', { body: { name }, cookie });
  }

  function rename(id: number | undefined, name: string): Promise<Answer> {
    return testApp.send('PATCH', `lots/${String(id)}`, { body: { name }, cookie });
  }

  function remove(id: number | undefined): Promise<Answer> {
    return testApp.send('DELETE', `lots/${String(id)}`, { cookie });
  }

  function search(text: string, joinCode = greenfield.joinCode): Promise<Answer> {
    return testApp.send('GET', `join/${joinCode}/lots?search=${encodeURIComponent(text)}`);
  }

  describe('for an HOA Admin', () => {
    it("shows only their own HOA's lots, in the order a person would list them", async () => {
      const answer = await list();

      expect(namesIn(answer)).toEqual(['Lot 2', 'Lot 12', 'Lot 14']);
      expect(answer.body).toMatchObject({ total: 3 });
    });

    it('gives a page at a time', async () => {
      const answer = await list('?page=2&pageSize=2');

      expect(namesIn(answer)).toEqual(['Lot 14']);
      expect(answer.body).toMatchObject({ total: 3 });
      expect((await list('?pageSize=101')).status).toBe(400);
    });

    it('adds a lot, and refuses a name the HOA already has', async () => {
      expect(await add(' Lot 15 ')).toMatchObject({ status: 201, body: { name: 'Lot 15' } });
      expect(await add('Lot 15')).toMatchObject({
        status: 400,
        body: {
          fields: [{ field: 'name', message: 'Your HOA already has a lot with this name.' }],
        },
      });
      expect((await add(' ')).status).toBe(400);
      // Another HOA's lot of the same name is no obstacle.
      expect((await add('Lot 120')).status).toBe(201);
    });

    it('renames a lot, and refuses a name that is taken', async () => {
      expect((await rename(greenfield.lotIds[1], 'Phase 1, Lot 2')).status).toBe(204);
      expect((await rename(greenfield.lotIds[0], 'Lot 12')).status).toBe(400);

      expect(namesIn(await list())).toEqual(['Lot 12', 'Lot 14', 'Phase 1, Lot 2']);
    });

    it('removes a lot, but not one somebody belongs to', async () => {
      await signedInAs(testDatabase, testApp.auth, {
        name: 'Ana Reyes',
        role: 'hoa_member',
        hoaId: greenfield.hoaId,
        lotId: greenfield.lotIds[0] ?? 0,
      });

      expect((await remove(greenfield.lotIds[1])).status).toBe(204);
      expect(await remove(greenfield.lotIds[0])).toMatchObject({
        status: 409,
        body: { code: 'lot_in_use' },
      });
      expect(namesIn(await list())).toEqual(['Lot 12', 'Lot 14']);
    });

    it("cannot rename or remove another HOA's lot, which looks like it does not exist", async () => {
      expect((await rename(westwood.lotIds[0], 'Mine now')).status).toBe(404);
      expect((await remove(westwood.lotIds[0])).status).toBe(404);

      const theirs = await testApp.send('GET', `join/${westwood.joinCode}/lots`);
      expect(namesIn(theirs)).toEqual(['Lot 12', 'Lot 120']);
    });
  });

  it.each(['hoa_member', 'security'] as const)('refuses the role %s', async (role) => {
    const person = await signedInAs(testDatabase, testApp.auth, {
      name: 'Rico Santos',
      role,
      hoaId: greenfield.hoaId,
      ...(role === 'hoa_member' ? { lotId: greenfield.lotIds[0] ?? 0 } : {}),
    });

    const asThem = { cookie: person.cookie };
    expect((await testApp.send('GET', 'lots', asThem)).status).toBe(403);
    const added = await testApp.send('POST', 'lots', { ...asThem, body: { name: 'Lot 99' } });
    expect(added.status).toBe(403);
  });

  describe('for a resident with the join link', () => {
    it("finds this HOA's matching lots only", async () => {
      expect(namesIn(await search('12'))).toEqual(['Lot 12']);
      expect(namesIn(await search('lot 1'))).toEqual(['Lot 12', 'Lot 14']);
      expect(namesIn(await search('nothing like it'))).toEqual([]);
    });

    it('takes every character as it is typed', async () => {
      expect(namesIn(await search('%'))).toEqual([]);
      expect(namesIn(await search('Lot_1'))).toEqual([]);
    });

    it('says which HOA the link is for, and whether it has lots yet', async () => {
      const empty = await createHoa(testDatabase, 'New HOA');

      expect((await testApp.send('GET', `join/${greenfield.joinCode}`)).body).toEqual({
        hoaId: greenfield.hoaId,
        hoaName: 'Greenfield Homes',
        hasLots: true,
      });
      expect((await testApp.send('GET', `join/${empty.joinCode}`)).body).toEqual({
        hoaId: empty.hoaId,
        hoaName: 'New HOA',
        hasLots: false,
      });
    });

    it('refuses a link that does not exist', async () => {
      const notValid = { status: 404, body: { code: 'join_link_not_valid' } };

      expect(await testApp.send('GET', 'join/made-up')).toMatchObject(notValid);
      expect(await search('12', 'made-up')).toMatchObject(notValid);
    });
  });

  describe('when a sign-up names a lot', () => {
    it("accepts one from this HOA's list", async () => {
      await expect(pick(greenfield, greenfield.lotIds[2])).resolves.toMatchObject({
        name: 'Lot 12',
      });
    });

    it("refuses another HOA's lot and one that does not exist, in the same words", async () => {
      const refusal = {
        code: 'invalid_input',
        fields: [{ field: 'lotId', message: 'Pick your lot from the list.' }],
      };

      await expect(pick(greenfield, westwood.lotIds[0])).rejects.toMatchObject(refusal);
      await expect(pick(greenfield, 999)).rejects.toMatchObject(refusal);
    });

    it('refuses everyone while the HOA has no lots', async () => {
      const empty = await createHoa(testDatabase, 'New HOA');

      await expect(pick(empty, westwood.lotIds[0])).rejects.toMatchObject({
        code: 'hoa_has_no_lots',
      });
    });
  });
});
