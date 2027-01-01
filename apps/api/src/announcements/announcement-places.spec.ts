import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createAccount, signInCookie } from '../../test/accounts.js';
import {
  idOf,
  membershipIdOf,
  type Person,
  postFields,
  postList,
  postView,
  problemsOf,
  turnAnnouncements,
} from '../../test/announcements.js';
import { newDevice, turnOn } from '../../test/devices.js';
import { turnFeature } from '../../test/features.js';
import { type FormFields, formOf } from '../../test/forms.js';
import { createHoa, signedInAs, type TestHoa } from '../../test/hoas.js';
import { startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { areas, auditEntries, hoaAreas, lots, memberships } from '../auth/auth.schema.js';
import { notifications } from '../notifications/notifications.schema.js';
import { announcementPlaces, announcements } from './announcements.schema.js';

const testDatabase = openTestDatabase();
const HOUR = 60 * 60 * 1000;
const bell = z.object({
  items: z.array(z.looseObject({ kind: z.string(), title: z.string().optional() })),
});
const placeChoices = z.strictObject({
  areas: z.array(
    z.strictObject({
      areaId: z.number().nullable(),
      name: z.string().nullable(),
      residents: z.number(),
      blocks: z.array(z.strictObject({ block: z.string(), residents: z.number() })),
    }),
  ),
  lotsWithoutBlock: z.number(),
  guards: z.number(),
});
interface PlaceOfTest {
  readonly areaId: number | null;
  readonly block: string | null;
}

const stored = () => testDatabase.across((tx) => tx.select().from(announcements));
const storedPlaces = () => testDatabase.across((tx) => tx.select().from(announcementPlaces));
const rename = (lotId: number, name: string) =>
  testDatabase.across((tx) => tx.update(lots).set({ name }).where(eq(lots.id, lotId)));
const blockOf = async (lotId: number) =>
  (
    await testDatabase.across((tx) =>
      tx.select({ block: lots.block }).from(lots).where(eq(lots.id, lotId)),
    )
  )[0]?.block;

const to = (places: readonly unknown[], more: FormFields = {}): FormFields => ({
  audience: 'places',
  places: JSON.stringify(places),
  guardsSee: 'false',
  ...more,
});
const moveTo = async (person: Person, lotId: number) => {
  const membershipId = await membershipIdOf(testDatabase, person.accountId);
  await testDatabase.across((tx) =>
    tx.update(memberships).set({ lotId }).where(eq(memberships.id, membershipId)),
  );
};
const aPhoto = () =>
  sharp({ create: { width: 40, height: 30, channels: 3, background: '#2f5d50' } })
    .jpeg()
    .toBuffer();

/** The places spec: tasks 1.1 to 1.6 of add-posts-for-phases-and-blocks. */
describe('announcements for some phases or blocks', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let riverside: TestHoa;
  let phase1: number;
  let phase2: number;
  /** Block 5, 6 and 3 of Phase 1, Block 3 of Phase 2, and a lot of Phase 2 without a block. */
  let lotOf: Record<'five' | 'six' | 'three' | 'otherThree' | 'plain', number>;
  let maria: Person;
  let juan: Person;
  let ana: Person;
  let dan: Person;
  let ben: Person;
  let cora: Person;
  let rico: Person;
  let pia: Person;
  let sam: Person;
  let block5: PlaceOfTest;
  let wholePhase2: PlaceOfTest;

  const as = (person: Parameters<typeof signedInAs>[2]): Promise<Person> =>
    signedInAs(testDatabase, testApp.auth, person);
  const memberIn = (name: string, lotId: number) =>
    as({ name, role: 'hoa_member', hoaId: greenfield.hoaId, lotId });

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    testApp.emails.sent.length = 0;
    testApp.emails.comeBack();
    testApp.files.files.clear();
    testApp.pushes.reset();
    greenfield = await createHoa(testDatabase, 'Greenfield Village', [
      'Block 5, Lot 1',
      'Block 6, Lot 1',
      'Block 3, Lot 1',
      'Blk 3 Lot 2',
      '12',
    ]);
    riverside = await createHoa(testDatabase, 'Riverside Homes', ['Block 5, Lot 1']);
    const { hoaId } = greenfield;
    const [five = 0, six = 0, three = 0, otherThree = 0, plain = 0] = greenfield.lotIds;
    lotOf = { five, six, three, otherThree, plain };
    [phase1, phase2] = await testDatabase.across(async (tx) => {
      const [village] = await tx
        .insert(areas)
        .values({ kind: 'village', name: 'Greenfield' })
        .returning();
      const phases = await tx
        .insert(areas)
        .values(
          ['Phase 1', 'Phase 2'].map((name) => ({
            kind: 'phase' as const,
            name,
            parentId: village?.id ?? 0,
          })),
        )
        .returning();
      await tx.insert(hoaAreas).values({ hoaId, areaId: village?.id ?? 0 });
      const [first = 0, second = 0] = phases.map(({ id }) => id);
      for (const [lotId, areaId] of [
        [five, first],
        [six, first],
        [three, first],
        [otherThree, second],
        [plain, second],
      ] as const) {
        await tx.update(lots).set({ areaId }).where(eq(lots.id, lotId));
      }
      return [first, second];
    });
    block5 = { areaId: phase1, block: '5' };
    wholePhase2 = { areaId: phase2, block: null };
    await turnAnnouncements(testDatabase, hoaId, true);
    await turnAnnouncements(testDatabase, riverside.hoaId, true);
    await turnFeature(testDatabase, hoaId, 'phone_notifications', true);
    maria = await as({ name: 'Maria Lim', role: 'hoa_admin', hoaId });
    juan = await memberIn('Juan Cruz', five);
    ana = await memberIn('Ana Reyes', six);
    dan = await memberIn('Dan Ocampo', three);
    ben = await memberIn('Ben Aquino', otherThree);
    cora = await memberIn('Cora Diaz', plain);
    rico = await as({ name: 'Rico Santos', role: 'security', hoaId });
    pia = await as({
      name: 'Pia Torres',
      role: 'hoa_member',
      hoaId: riverside.hoaId,
      lotId: riverside.lotIds[0] ?? 0,
    });
    const owner = await createAccount(testApp.auth, testDatabase.db, 'Sam Navarro', {
      productOwner: true,
    });
    sam = { ...owner, cookie: await signInCookie(testApp.auth, owner.email) };
    testApp.logged.length = 0;
  });

  afterEach(async () => {
    await testApp.announcementEmailsTried();
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  const send = (fields: FormFields, photo?: Uint8Array) =>
    testApp.send('POST', 'announcements', {
      cookie: maria.cookie,
      body: formOf(
        postFields(fields),
        photo === undefined ? undefined : { content: photo, name: 'photo.jpg', field: 'photo' },
      ),
    });
  const post = async (
    places: readonly PlaceOfTest[],
    more: FormFields = {},
    photo?: Uint8Array,
  ) => {
    const { status, body } = await send(to(places, more), photo);
    expect(status).toBe(201);
    await testApp.announcementEmailsTried();
    return idOf(body);
  };
  const refusal = async (fields: FormFields) => {
    const { status, body } = await send(fields);
    expect(status).toBe(400);
    return problemsOf(body);
  };
  const open = ({ cookie }: Person, id: number, rest = '') =>
    testApp.send('GET', `announcements/${String(id)}${rest}`, { cookie });
  const read = async (by: Person, id: number) => postView.parse((await open(by, id)).body);
  const list = async ({ cookie }: Person) =>
    postList.parse((await testApp.send('GET', 'announcements', { cookie })).body).items;
  const sees = async (person: Person) => (await list(person)).length > 0;
  const whoSees = async (people: Readonly<Record<string, Person>>) => {
    const names: string[] = [];
    for (const [name, person] of Object.entries(people)) {
      if (await sees(person)) {
        names.push(name);
      }
    }
    return names;
  };
  const bellOf = async ({ cookie }: Person) =>
    bell
      .parse((await testApp.send('GET', 'notifications', { cookie })).body)
      .items.filter(({ kind }) => kind === 'announcement').length;
  /** What someone gets when they ask for a post in every way there is. */
  const allOf = async (person: Person, id: number) => ({
    listed: await sees(person),
    post: await open(person, id),
    photo: (await open(person, id, '/photo')).status,
    fresh: (await testApp.send('GET', 'announcements/new-count', { cookie: person.cookie })).body,
  });
  /** The same answers as for a post that does not exist. */
  const nothing = async (person: Person) => ({
    listed: false,
    post: await open(person, 999_999),
    photo: 404,
    fresh: { count: 0 },
  });
  const choices = async ({ cookie }: Person = maria) =>
    placeChoices.parse((await testApp.send('GET', 'announcements/places', { cookie })).body);

  describe('the block of a lot', () => {
    it('Names with a block, Block with a letter, and Name without a block', async () => {
      const blocks: [string, string | null][] = [
        ['Block 3, Lot 12', '3'],
        ['Blk 3 Lot 12', '3'],
        ['BLOCK 03 LOT 12', '3'],
        ['Blk.3 Lot 12', '3'],
        ['Blk3 L12', '3'],
        ['Phase 1 Block 05 Lot 2', '5'],
        ['Block 5A, Lot 1', '5A'],
        ['block b lot 2', 'B'],
        ['Block 10 Lot 5', '10'],
        ['B3 L12', null],
        ['14', null],
        ['Lot 14', null],
        ['Block Lot 12', null],
        ['Blockade Street 4', null],
        ['Block', null],
      ];
      for (const [name, block] of blocks) {
        await rename(lotOf.five, name);
        expect([name, await blockOf(lotOf.five)]).toEqual([name, block]);
      }

      await rename(lotOf.five, 'B3 L12');
      expect((await choices()).lotsWithoutBlock).toBe(2);
      // A post for their phase reaches those lots.
      await post([wholePhase2]);
      expect(await sees(cora)).toBe(true);
    });

    it('Renamed lot', async () => {
      await rename(lotOf.five, 'Block 4, Lot 1');

      await post([{ areaId: phase1, block: '4' }]);

      expect(await whoSees({ juan, ana })).toEqual(['juan']);
      expect(await refusal(to([block5]))).toMatchObject([{ field: 'places' }]);
    });
  });

  describe('what an admin picks from', () => {
    it('Number of people', async () => {
      expect(await choices()).toEqual({
        areas: [
          {
            areaId: phase1,
            name: 'Phase 1',
            residents: 3,
            blocks: [
              { block: '3', residents: 1 },
              { block: '5', residents: 1 },
              { block: '6', residents: 1 },
            ],
          },
          {
            areaId: phase2,
            name: 'Phase 2',
            residents: 2,
            blocks: [{ block: '3', residents: 1 }],
          },
        ],
        lotsWithoutBlock: 1,
        guards: 1,
      });
    });

    it('HOA without phases and blocks', async () => {
      await testDatabase.across((tx) =>
        tx.update(lots).set({ name: 'Lot 1' }).where(eq(lots.hoaId, riverside.hoaId)),
      );
      const liza = await as({ name: 'Liza Tan', role: 'hoa_admin', hoaId: riverside.hoaId });

      expect(await choices(liza)).toEqual({
        areas: [{ areaId: null, name: null, residents: 1, blocks: [] }],
        lotsWithoutBlock: 1,
        guards: 0,
      });
    });

    it('Member or guard asks for places', async () => {
      for (const person of [juan, rico, sam]) {
        expect((await testApp.send('GET', 'announcements/places', person)).status).toBe(403);
      }
      expect((await testApp.send('GET', 'announcements/places')).status).toBe(401);
    });

    it('Announcements off', async () => {
      const id = await post([block5]);
      await turnAnnouncements(testDatabase, greenfield.hoaId, false);

      const answers = [
        await testApp.send('GET', 'announcements/places', maria),
        await send(to([block5])),
        await open(juan, id),
        await testApp.send('GET', 'announcements', juan),
      ];

      const [off] = answers;
      expect(off?.status).toBeGreaterThanOrEqual(400);
      expect(new Set(answers.map(({ status }) => status)).size).toBe(1);
      expect(await bellOf(juan)).toBe(0);
      expect(await stored()).toHaveLength(1);
    });
  });

  describe('sending a post to phases and blocks', () => {
    it('Post to two places', async () => {
      const id = await post([wholePhase2, block5]);

      expect(await whoSees({ maria, juan, ana, dan, ben, cora, rico, pia })).toEqual([
        'maria',
        'juan',
        'ben',
        'cora',
      ]);
      expect((await read(maria, id)).admin).toMatchObject({ audience: 'places', guardsSee: false });
    });

    it('Who it is for', async () => {
      const id = await post([wholePhase2, block5]);

      // In the order people expect, whatever order they were picked in.
      expect((await read(juan, id)).places).toEqual(['Phase 1, Block 5', 'Phase 2']);
      expect((await list(ben))[0]?.places).toEqual(['Phase 1, Block 5', 'Phase 2']);
      expect((await read(juan, id)).admin).toBeUndefined();
    });

    it('names blocks alone in a village without phases, and the village when there are two', async () => {
      const liza = await as({ name: 'Liza Tan', role: 'hoa_admin', hoaId: riverside.hoaId });
      const send5 = async (areaId: number | null) =>
        testApp.send('POST', 'announcements', {
          cookie: liza.cookie,
          body: formOf(postFields(to([{ areaId, block: '5' }]))),
        });
      const placesOf = async () => (await list(liza)).map(({ places }) => places);

      expect((await send5(null)).status).toBe(201);
      expect(await placesOf()).toEqual([['Block 5']]);
      const [maple = 0, aspen = 0] = await testDatabase.across(async (tx) => {
        const made = await tx
          .insert(areas)
          .values(['Maple Grove', 'Aspen'].map((name) => ({ kind: 'village' as const, name })))
          .returning();
        return made.map(({ id }) => id);
      });
      await testDatabase.across((tx) =>
        tx.update(lots).set({ areaId: maple }).where(eq(lots.hoaId, riverside.hoaId)),
      );
      expect((await send5(maple)).status).toBe(201);
      expect((await placesOf())[0]).toEqual(['Block 5']);
      await testDatabase.across((tx) =>
        tx.insert(lots).values({ hoaId: riverside.hoaId, name: 'Block 5, Lot 2', areaId: aspen }),
      );
      expect((await placesOf())[0]).toEqual(['Maple Grove, Block 5']);
    });

    it('Phase and one of its blocks', async () => {
      const id = await post([wholePhase2, { areaId: phase2, block: '3' }, wholePhase2]);

      expect(await storedPlaces()).toHaveLength(2);
      expect(await list(ben)).toHaveLength(1);
      expect(await bellOf(ben)).toBe(1);
      const news = await testDatabase.across((tx) =>
        tx.$count(notifications, eq(notifications.accountId, ben.accountId)),
      );
      expect(news).toBe(1);
      for (const name of ['Ella Ramos', 'Fe Santos', 'Gio Lim']) {
        await memberIn(name, lotOf.otherThree);
      }
      // Ben, Cora, the three and Maria.
      expect((await read(maria, id)).admin?.seenBy).toEqual({ seen: 2, readers: 6 });
    });

    it('Same block in two phases', async () => {
      await post([{ areaId: phase1, block: '3' }]);

      expect(await whoSees({ dan, ben })).toEqual(['dan']);
    });

    it('Nobody lives there yet', async () => {
      await testDatabase.across((tx) =>
        tx.insert(lots).values({ hoaId: greenfield.hoaId, name: 'Block 9, Lot 1', areaId: phase1 }),
      );

      await post([{ areaId: phase1, block: '9' }], { important: 'true' });

      expect(await whoSees({ maria, juan, ana, dan, ben, cora, rico })).toEqual(['maria']);
      expect(testApp.emails.sent.map((email) => email.to)).toEqual([maria.email]);
    });

    it('Nothing picked', async () => {
      const message = 'Choose at least one phase or block.';

      expect(await refusal(to([]))).toEqual([{ field: 'places', message }]);
      expect(await refusal({ audience: 'places' })).toEqual([{ field: 'places', message }]);
      expect(await stored()).toEqual([]);
    });

    it('Place that is not there', async () => {
      const [other] = await testDatabase.across((tx) =>
        tx.insert(areas).values({ kind: 'village', name: 'Riverside' }).returning(),
      );
      const theirs = other?.id ?? 0;
      await testDatabase.across((tx) =>
        tx.update(lots).set({ areaId: theirs }).where(eq(lots.hoaId, riverside.hoaId)),
      );

      const answers = [];
      for (const place of [
        { areaId: 999_999, block: null },
        { areaId: phase1, block: '77' },
        { areaId: theirs, block: null },
        { areaId: theirs, block: '5' },
        { areaId: null, block: '5' },
      ]) {
        answers.push(JSON.stringify(await refusal(to([block5, place]))));
      }

      expect([...new Set(answers)]).toEqual([
        JSON.stringify([
          { field: 'places', message: 'A phase or block is not there any more. Choose again.' },
        ]),
      ]);
      expect(await stored()).toEqual([]);
      expect(await storedPlaces()).toEqual([]);
    });

    it('refuses places that are not places', async () => {
      for (const places of [
        'Phase 1',
        '{}',
        '[{"areaId":null,"block":null}]',
        '[{"areaId":"1","block":null}]',
        `[{"areaId":${String(phase1)},"block":"5","name":"Phase 1"}]`,
      ]) {
        expect((await refusal({ ...to([]), places }))[0]?.field).toMatch(/^places/);
      }
      expect(await stored()).toEqual([]);
    });

    it('Too many places', async () => {
      const many = Array.from({ length: 51 }, (_, at) => ({
        areaId: phase1,
        block: String(at + 1),
      }));

      expect(await refusal(to(many))).toEqual([
        { field: 'places', message: 'Choose at most 50, or pick whole phases.' },
      ]);
    });

    it('Places with another choice, and Guards switch with another choice', async () => {
      for (const audience of ['everyone', 'residents']) {
        const withPlaces = await refusal({ audience, places: JSON.stringify([block5]) });
        expect(withPlaces.map(({ field }) => field)).toEqual(['places']);
        const withGuards = await refusal({ audience, guardsSee: 'true' });
        expect(withGuards.map(({ field }) => field)).toEqual(['guardsSee']);
      }
      expect(await stored()).toEqual([]);
    });

    it('Sent twice', async () => {
      const fields = postFields(to([block5]));
      const sendIt = () =>
        testApp.send('POST', 'announcements', { cookie: maria.cookie, body: formOf(fields) });

      const first = await sendIt();
      // Also when the block is not there any more by then.
      await rename(lotOf.five, 'Block 4, Lot 1');
      const second = await sendIt();

      expect(idOf(second.body)).toBe(idOf(first.body));
      expect(await storedPlaces()).toHaveLength(1);
    });

    it('Edit tries to change the places', async () => {
      const id = await post([block5]);
      const edit = { title: 'Changed', text: 'Changed too.' };

      for (const more of [
        { places: JSON.stringify([wholePhase2]) },
        { guardsSee: 'true' },
        { audience: 'everyone' },
      ]) {
        const answer = await testApp.send('PATCH', `announcements/${String(id)}`, {
          cookie: maria.cookie,
          body: formOf({ ...edit, ...more }),
        });
        expect(answer.status).toBe(400);
      }

      expect(await whoSees({ juan, ana, ben, rico })).toEqual(['juan']);
      expect((await read(juan, id)).title).not.toBe('Changed');
    });
  });

  describe('who sees such a post', () => {
    it('Member of another block', async () => {
      const id = await post([block5], {}, await aPhoto());

      expect((await open(juan, id, '/photo')).status).toBe(200);
      expect(await allOf(ana, id)).toEqual(await nothing(ana));
    });

    it('Another HOA', async () => {
      const id = await post([block5], {}, await aPhoto());

      // Pia lives in a Block 5 as well.
      expect(await allOf(pia, id)).toEqual(await nothing(pia));
    });

    it('News of a post for others', async () => {
      const addresses = new Map<Person, string>();
      for (const person of [juan, ana, rico]) {
        const device = newDevice();
        await turnOn(testApp, person, device, true);
        addresses.set(person, device.address);
      }
      const phone = (person: Person) => testApp.pushes.sentTo(addresses.get(person) ?? '').length;
      const before = phone(juan);

      await post([block5], { important: 'true' });
      await testApp.sendWaitingPushes(new Date());

      expect(await bellOf(juan)).toBe(1);
      expect(await bellOf(ana)).toBe(0);
      expect(testApp.emails.sent.map((email) => email.to).toSorted()).toEqual(
        [maria.email, juan.email].toSorted(),
      );
      expect([phone(juan), phone(ana), phone(rico)]).toEqual([before + 1, before, before]);
    });

    it('Guards chosen', async () => {
      const device = newDevice();
      await turnOn(testApp, rico, device, true);
      const before = testApp.pushes.sentTo(device.address).length;

      const id = await post([block5], { guardsSee: 'true', important: 'true' }, await aPhoto());
      await testApp.sendWaitingPushes(new Date());

      expect((await open(rico, id, '/photo')).status).toBe(200);
      expect((await read(rico, id)).places).toEqual(['Phase 1, Block 5']);
      expect(await sees(rico)).toBe(true);
      expect(testApp.emails.sentTo(rico.email)).toHaveLength(1);
      expect(testApp.pushes.sentTo(device.address)).toHaveLength(before + 1);
      expect((await read(maria, id)).admin?.guardsSee).toBe(true);
    });

    it('Guards not chosen', async () => {
      const id = await post([block5], { important: 'true' }, await aPhoto());

      expect(await allOf(rico, id)).toEqual(await nothing(rico));
      expect(testApp.emails.sentTo(rico.email)).toEqual([]);
    });
  });

  describe('following the lot', () => {
    it('Moved to another block, and News after moving to another block', async () => {
      await post([block5], { title: 'For Block 5' });
      await post([{ areaId: phase1, block: '6' }], { title: 'For Block 6' });
      expect((await list(juan)).map(({ title }) => title)).toEqual(['For Block 5']);
      expect(await bellOf(juan)).toBe(1);

      await moveTo(juan, lotOf.six);

      expect((await list(juan)).map(({ title }) => title)).toEqual(['For Block 6']);
      expect(await bellOf(juan)).toBe(0);
    });

    it('Moved before the email went out', async () => {
      const device = newDevice();
      await turnOn(testApp, juan, device, true);
      const before = testApp.pushes.sentTo(device.address).length;
      testApp.emails.goDown();
      testApp.pushes.behave('down');
      await post([block5], { important: 'true' });

      await moveTo(juan, lotOf.six);
      testApp.emails.comeBack();
      testApp.pushes.behave(201);
      await testApp.retryAnnouncementEmails(new Date(Date.now() + 2 * HOUR));
      await testApp.sendWaitingPushes(new Date(Date.now() + HOUR));

      expect(testApp.emails.sent.map((email) => email.to)).toEqual([maria.email]);
      expect(testApp.pushes.sentTo(device.address)).toHaveLength(before);
    });

    it('Joined later', async () => {
      await post([block5], { important: 'true' });
      await testDatabase.across((tx) =>
        tx.update(announcements).set({ createdAt: new Date(Date.now() - HOUR) }),
      );

      const ella = await memberIn('Ella Ramos', lotOf.five);

      const posts = await list(ella);
      expect(posts.map(({ isNew }) => isNew)).toEqual([false]);
      expect(testApp.emails.sentTo(ella.email)).toEqual([]);
    });

    it('Place that is gone', async () => {
      await post([block5]);

      await rename(lotOf.five, 'Block 4, Lot 1');

      const everyone = { maria, juan, ana, dan, ben, cora, rico };
      expect(await whoSees(everyone)).toEqual(['maria']);
      // Not even when its rows are gone.
      await testDatabase.across((tx) => tx.delete(announcementPlaces));
      expect(await whoSees(everyone)).toEqual(['maria']);
    });

    it('Deleting a phase that a post names', async () => {
      const id = await post([wholePhase2]);
      await testDatabase.across(async (tx) => {
        await tx.update(lots).set({ areaId: null }).where(eq(lots.areaId, phase2));
        await tx.delete(hoaAreas);
      });

      const { status, body } = await testApp.send('DELETE', `areas/${String(phase2)}`, sam);

      expect(status).toBe(409);
      expect(body).toMatchObject({ code: 'in_use' });
      expect((await read(maria, id)).places).toEqual(['Phase 2']);
      expect(await whoSees({ ben, cora, rico })).toEqual([]);
      // Deleting the post lets go of the phase.
      await testApp.send('DELETE', `announcements/${String(id)}`, maria);
      expect(await storedPlaces()).toEqual([]);
      expect((await testApp.send('DELETE', `areas/${String(phase2)}`, sam)).status).toBe(204);
    });
  });

  describe('the count of a small group', () => {
    it('Four residents, and Five residents', async () => {
      for (const name of ['Ella Ramos', 'Fe Santos', 'Gio Lim']) {
        await memberIn(name, lotOf.five);
      }
      const id = await post([block5]);
      await list(juan);
      expect((await read(maria, id)).admin?.seenBy).toBeNull();

      await memberIn('Hana Uy', lotOf.five);

      // The five and Maria. Maria and Juan have seen it.
      expect((await read(maria, id)).admin?.seenBy).toEqual({ seen: 2, readers: 6 });
    });

    it('One household with admins and guards', async () => {
      const { hoaId } = greenfield;
      await as({ name: 'Carlo Reyes', role: 'hoa_admin', hoaId });
      await as({ name: 'Nilo Bautista', role: 'security', hoaId });
      const id = await post([block5], { guardsSee: 'true' });
      for (const person of [juan, rico]) {
        await list(person);
      }

      const answer = await read(maria, id);

      expect(answer.admin?.seenBy).toBeNull();
      expect((await list(maria))[0]?.admin?.seenBy).toBeNull();
    });
  });

  describe('limits and records', () => {
    it('Fourth Important post', async () => {
      for (let sent = 0; sent < 3; sent += 1) {
        await post([block5], { important: 'true' });
      }

      const { status } = await send(to([wholePhase2], { important: 'true' }));

      expect(status).toBe(409);
      expect(await stored()).toHaveLength(3);
    });

    it('Audit trail', async () => {
      const id = await post([wholePhase2, block5], { guardsSee: 'true' });

      const [entry] = await testDatabase.across((tx) =>
        tx.select().from(auditEntries).where(eq(auditEntries.hoaId, greenfield.hoaId)),
      );
      expect(entry).toMatchObject({
        action: 'announcement_posted',
        actorAccountId: maria.accountId,
        targetId: id,
        details: { important: false, places: 'Phase 1, Block 5; Phase 2', guardsSee: true },
      });
      const logs = testApp.logged.join('\n');
      expect(logs).toContain('announcement_posted');
      for (const secret of ['Block 5', 'Phase 2', 'Water', juan.email]) {
        expect(logs).not.toContain(secret);
      }
    });

    it('Support view', async () => {
      const id = await post([block5], { guardsSee: 'true' });

      const { body } = await testApp.send(
        'GET',
        `hoas/${String(greenfield.hoaId)}/announcements`,
        sam,
      );

      expect(postList.parse(body).items).toMatchObject([
        {
          id,
          places: ['Phase 1, Block 5'],
          admin: { audience: 'places', guardsSee: true, seenBy: null },
        },
      ]);
      const entries = await testDatabase.across((tx) =>
        tx.select({ action: auditEntries.action }).from(auditEntries).orderBy(auditEntries.id),
      );
      expect(entries.at(-1)?.action).toBe('support_announcements_viewed');
    });
  });
});
