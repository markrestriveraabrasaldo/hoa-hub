import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createAccount, signInCookie, TEST_PASSWORD } from '../../test/accounts.js';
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
import { type FormFields, formOf } from '../../test/forms.js';
import { createHoa, requestedBy, signedInAs, type TestHoa } from '../../test/hoas.js';
import { startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { auditEntries, estates } from '../auth/auth.schema.js';
import { notifications } from '../notifications/notifications.schema.js';
import { dayIn, daysBefore } from '../payments/hoa-calendar.js';
import { announcements, announcementViews } from './announcements.schema.js';

const testDatabase = openTestDatabase();
const HOUR = 60 * 60 * 1000;
const MANILA = 'Asia/Manila';
const bell = z.object({
  items: z.array(z.looseObject({ kind: z.string(), title: z.string().optional() })),
});

const stored = () =>
  testDatabase.across((tx) =>
    tx
      .select({
        id: announcements.id,
        title: announcements.title,
        text: announcements.body,
        audience: announcements.audience,
        isImportant: announcements.isImportant,
        isPinned: announcements.isPinned,
        endedAt: announcements.endedAt,
        authorAccountId: announcements.authorAccountId,
      })
      .from(announcements)
      .orderBy(announcements.id),
  );

const told = (accountId: number) =>
  testDatabase.across((tx) => tx.$count(notifications, eq(notifications.accountId, accountId)));

/** The clock of the server, at this hour of this day in the HOA's time. */
const clockAt = (day: string, hour: number) => {
  vi.useFakeTimers({
    toFake: ['Date'],
    now: new Date(`${day}T${String(hour).padStart(2, '0')}:00:00+08:00`),
  });
};

const today = () => dayIn(MANILA, new Date());
const yesterday = () => daysBefore(today(), 1);

/** The posts spec: tasks 1.1, 1.2, 1.4, 1.5, 1.8 and 1.10 of add-announcements. */
describe('announcements of an HOA', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let riverside: TestHoa;
  let lotId: number;
  let maria: Person;
  let carlo: Person;
  let juan: Person;
  let ana: Person;
  let rico: Person;
  let liza: Person;
  let sam: Person;
  let elena: Person;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    testApp.emails.sent.length = 0;
    testApp.files.files.clear();
    testApp.logged.length = 0;
    greenfield = await createHoa(testDatabase, 'Greenfield Village', ['Lot 14']);
    riverside = await createHoa(testDatabase, 'Riverside Homes', ['Lot 1']);
    [lotId = 0] = greenfield.lotIds;
    const { hoaId } = greenfield;
    await turnAnnouncements(testDatabase, hoaId, true);
    await turnAnnouncements(testDatabase, riverside.hoaId, true);
    const as = (person: Parameters<typeof signedInAs>[2]): Promise<Person> =>
      signedInAs(testDatabase, testApp.auth, person);
    maria = await as({ name: 'Maria Lim', role: 'hoa_admin', hoaId });
    carlo = await as({ name: 'Carlo Reyes', role: 'hoa_admin', hoaId });
    juan = await as({ name: 'Juan Cruz', role: 'hoa_member', hoaId, lotId });
    ana = await as({ name: 'Ana Reyes', role: 'hoa_member', hoaId, lotId });
    rico = await as({ name: 'Rico Santos', role: 'security', hoaId });
    liza = await as({ name: 'Liza Tan', role: 'hoa_admin', hoaId: riverside.hoaId });
    const owner = await createAccount(testApp.auth, testDatabase.db, 'Sam Navarro', {
      productOwner: true,
    });
    sam = { ...owner, cookie: await signInCookie(testApp.auth, owner.email) };
    const [estate] = await testDatabase.db
      .insert(estates)
      .values({ name: 'Greenwoods Estate' })
      .returning({ id: estates.id });
    elena = await as({ name: 'Elena Cruz', role: 'estate_admin', estateId: estate?.id ?? 0 });
  });

  afterEach(async () => {
    vi.useRealTimers();
    await testApp.announcementEmailsTried();
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  const send = (more: FormFields = {}, { cookie }: { cookie?: string } = maria) =>
    testApp.send('POST', 'announcements', {
      body: formOf(postFields(more)),
      ...(cookie === undefined ? {} : { cookie }),
    });
  const post = async (more: FormFields = {}, by = maria) => idOf((await send(more, by)).body);
  const list = async ({ cookie }: Person, query = '') =>
    postList.parse((await testApp.send('GET', `announcements${query}`, { cookie })).body);
  const titles = async (by: Person, query = '') =>
    (await list(by, query)).items.map(({ title }) => title);
  const open = ({ cookie }: { cookie?: string }, id: number, rest = '') =>
    testApp.send(
      'GET',
      `announcements/${String(id)}${rest}`,
      cookie === undefined ? {} : { cookie },
    );
  const read = async (by: Person, id: number) => postView.parse((await open(by, id)).body);
  const edit = (id: number, fields: FormFields, { cookie }: Person = maria) =>
    testApp.send('PATCH', `announcements/${String(id)}`, { cookie, body: formOf(fields) });
  const same = { title: 'Water interruption on Friday', text: 'Now from 10 AM to 2 PM.' };
  const act = (
    method: 'POST' | 'PUT' | 'DELETE',
    id: number,
    rest: string,
    { cookie }: Person = maria,
    body?: unknown,
  ) => testApp.send(method, `announcements/${String(id)}${rest}`, { cookie, body });
  const pin = (id: number, isPinned = true, by = maria) => act('PUT', id, '/pin', by, { isPinned });
  const end = (id: number, by = maria) => act('POST', id, '/end', by);
  const showAgain = (id: number, by = maria) => act('POST', id, '/show', by);
  const remove = (id: number, by = maria) => act('DELETE', id, '', by);
  const newCount = async ({ cookie }: Person) =>
    z
      .object({ count: z.number() })
      .parse((await testApp.send('GET', 'announcements/new-count', { cookie })).body).count;
  const bellOf = async ({ cookie }: Person) =>
    bell
      .parse((await testApp.send('GET', 'notifications', { cookie })).body)
      .items.filter(({ kind }) => kind === 'announcement')
      .map(({ title }) => title);
  const audit = (hoaId = greenfield.hoaId) =>
    testDatabase.across((tx) =>
      tx
        .select({
          action: auditEntries.action,
          actorAccountId: auditEntries.actorAccountId,
          targetId: auditEntries.targetId,
        })
        .from(auditEntries)
        .where(eq(auditEntries.hoaId, hoaId))
        .orderBy(auditEntries.id),
    );
  /** To an estate, nothing of an HOA exists: its people get "not found" where others get "not allowed". */
  const refusalOf = (person: Person) => (person === elena ? 404 : 403);

  const support = (hoaId: number, by = sam, query = '') =>
    testApp.send('GET', `hoas/${String(hoaId)}/announcements${query}`, by);

  describe('posting', () => {
    it('Admin posts', async () => {
      const id = await post();

      expect(await titles(juan)).toEqual(['Water interruption on Friday']);
      const mine = await read(juan, id);
      expect(mine).toMatchObject({ id, isPinned: false, isImportant: false, editedOn: null });
      expect(mine.postedOn).toBe(today());
      // Readers are told "HOA office", never which admin wrote it.
      expect(JSON.stringify(mine)).not.toContain('Maria');
      expect((await read(carlo, id)).admin?.postedBy).toBe('Maria Lim');
      expect(await audit()).toEqual([
        { action: 'announcement_posted', actorAccountId: maria.accountId, targetId: id },
      ]);
    });

    it('Web address in the text, and Text with code in it', async () => {
      const text = 'See https://example.test/notice <script>alert(1)</script> <b>now</b>';
      const id = await post({ text });

      // The server keeps and gives it as it was typed. The screens draw it as plain text.
      expect((await read(juan, id)).text).toBe(text);
    });

    it('tells the form how many people a post reaches, and how many Important posts are left', async () => {
      await post({ important: 'true' });
      await post({ important: 'true', title: 'Pool closed on Monday' });

      const { status, body } = await testApp.send('GET', 'announcements/about-new', carlo);

      expect(status).toBe(200);
      expect(body).toEqual({
        today: today(),
        readers: { everyone: 5, residents: 4 },
        importantLeft: 1,
      });
      for (const person of [juan, rico, sam, elena]) {
        const refused = await testApp.send('GET', 'announcements/about-new', person);
        expect(refused.status).toBe(refusalOf(person));
      }
    });

    it('Member or guard tries to post', async () => {
      for (const person of [juan, rico, elena, sam]) {
        expect((await send({}, person)).status).toBe(refusalOf(person));
      }
      expect((await send({}, {})).status).toBe(401);

      expect(await stored()).toEqual([]);
      expect(await audit()).toEqual([]);
    });

    it('Missing or too long', async () => {
      const refused = async (fields: FormFields) => {
        const { status, body } = await send(fields);
        expect(status).toBe(400);
        return problemsOf(body);
      };

      expect(await refused({ title: ' ' })).toEqual([
        { field: 'title', message: 'Enter a title.' },
      ]);
      expect(await refused({ title: 'a'.repeat(101) })).toEqual([
        { field: 'title', message: 'Use at most 100 characters.' },
      ]);
      expect(await refused({ text: '' })).toEqual([{ field: 'text', message: 'Enter the text.' }]);
      expect(await refused({ text: 'a'.repeat(2001) })).toEqual([
        { field: 'text', message: 'Use at most 2,000 characters.' },
      ]);
      expect((await refused({ audience: 'guards' }))[0]?.field).toBe('audience');
      expect((await send({ title: 'a'.repeat(100), text: 'a'.repeat(2000) })).status).toBe(201);
      expect(await stored()).toHaveLength(1);
    });

    it('Sent twice', async () => {
      const fields = postFields({ important: 'true' });
      const first = await testApp.send('POST', 'announcements', {
        cookie: maria.cookie,
        body: formOf(fields),
      });
      const second = await testApp.send('POST', 'announcements', {
        cookie: maria.cookie,
        body: formOf(fields),
      });
      await testApp.announcementEmailsTried();

      expect(idOf(second.body)).toBe(idOf(first.body));
      expect(await stored()).toHaveLength(1);
      expect(await told(juan.accountId)).toBe(1);
      expect(testApp.emails.sentTo(juan.email)).toHaveLength(1);
      expect(await audit()).toHaveLength(1);
    });

    it('Request key of someone else', async () => {
      const requestKey = 'b2f0a9d2-6f0e-4b43-9a59-0d8d1f1f7a11';
      const theirs = await post({ requestKey, title: 'Riverside clean-up day' }, liza);

      const mine = await post({ requestKey });

      expect(mine).not.toBe(theirs);
      expect(await titles(maria)).toEqual(['Water interruption on Friday']);
      expect(await titles(liza)).toEqual(['Riverside clean-up day']);
    });

    it('Request key of another admin of the same HOA', async () => {
      const requestKey = 'b2f0a9d2-6f0e-4b43-9a59-0d8d1f1f7a11';
      const theirs = await post({ requestKey, title: 'Pool closed on Monday' }, carlo);

      const mine = await post({ requestKey });

      expect(mine).not.toBe(theirs);
      expect(await stored()).toMatchObject([
        { id: theirs, authorAccountId: carlo.accountId, title: 'Pool closed on Monday' },
        { id: mine, authorAccountId: maria.accountId, title: 'Water interruption on Friday' },
      ]);
    });
  });

  describe('who sees a post', () => {
    it('Post for everyone', async () => {
      await post();

      for (const person of [juan, ana, rico, maria, carlo]) {
        expect(await titles(person)).toEqual(['Water interruption on Friday']);
      }
    });

    it('Guard and a post for residents', async () => {
      const id = await post({ audience: 'residents', important: 'true' });
      await testApp.announcementEmailsTried();

      expect(await titles(rico)).toEqual([]);
      expect(await newCount(rico)).toBe(0);
      expect((await open(rico, id)).status).toBe(404);
      expect((await open(rico, id, '/photo')).status).toBe(404);
      // A guard has no bell, and nothing is kept to tell or email them.
      expect(await told(rico.accountId)).toBe(0);
      expect(testApp.emails.sentTo(rico.email)).toEqual([]);
      expect(testApp.emails.sentTo(juan.email)).toHaveLength(1);
      expect(await titles(juan)).toEqual(['Water interruption on Friday']);
    });

    it('Edit tries to change who sees it', async () => {
      const id = await post({ audience: 'residents', important: 'true' });
      await testApp.announcementEmailsTried();
      testApp.emails.sent.length = 0;

      const { status } = await edit(id, { ...same, endsOn: '', audience: 'everyone' });
      await testApp.announcementEmailsTried();

      expect(status).toBe(400);
      expect(await stored()).toMatchObject([
        { audience: 'residents', text: postFields().text, isImportant: true },
      ]);
      expect(await titles(rico)).toEqual([]);
      expect(await told(rico.accountId)).toBe(0);
      expect(testApp.emails.sent).toEqual([]);
    });

    it('Another HOA', async () => {
      const id = await post();

      expect(await titles(liza)).toEqual([]);
      expect(await newCount(liza)).toBe(0);
      expect((await open(liza, id)).status).toBe(404);
      expect((await open(liza, id, '/photo')).status).toBe(404);
    });

    it('Estate Admin or visitor', async () => {
      const id = await post();

      for (const path of ['', '/new-count', `/${String(id)}`, `/${String(id)}/photo`]) {
        const asEstateAdmin = await testApp.send('GET', `announcements${path}`, elena);
        expect(asEstateAdmin.status).toBe(404);
        // A visitor with the link of a pass is not signed in.
        expect((await testApp.send('GET', `announcements${path}`)).status).toBe(401);
      }
    });

    it('Not approved, removed or locked', async () => {
      await post();
      const waiting = await requestedBy(testDatabase, testApp.auth, {
        name: 'Ben Santos',
        hoaId: greenfield.hoaId,
        lotId,
      });
      const waitingCookie = await signInCookie(testApp.auth, waiting.email);
      await testApp.send(
        'POST',
        `members/${String(await membershipIdOf(testDatabase, ana.accountId))}/remove`,
        maria,
      );
      for (let tries = 0; tries < 5; tries += 1) {
        await testApp.send('POST', 'auth/sign-in', {
          body: { email: juan.email, password: 'not-the-password' },
        });
      }
      const locked = await testApp.send('POST', 'auth/sign-in', {
        body: { email: juan.email, password: TEST_PASSWORD },
      });

      expect((await testApp.send('GET', 'announcements', { cookie: waitingCookie })).status).toBe(
        403,
      );
      expect((await testApp.send('GET', 'announcements', ana)).status).toBeGreaterThanOrEqual(401);
      // The correct password of a locked account opens nothing.
      expect(locked.status).toBeGreaterThanOrEqual(400);
      expect((await testApp.send('GET', 'announcements', { cookie: locked.cookie })).status).toBe(
        401,
      );
    });

    it('Joined later', async () => {
      const id = await post({ important: 'true' });
      await testApp.announcementEmailsTried();

      const ben = await signedInAs(testDatabase, testApp.auth, {
        name: 'Ben Santos',
        role: 'hoa_member',
        hoaId: greenfield.hoaId,
        lotId,
      });
      await testApp.retryAnnouncementEmails(new Date(Date.now() + 2 * HOUR));

      expect(await newCount(ben)).toBe(0);
      expect((await list(ben)).items).toMatchObject([{ id, isNew: false }]);
      expect(await told(ben.accountId)).toBe(0);
      expect(testApp.emails.sentTo(ben.email)).toEqual([]);
    });
  });

  describe('new announcements', () => {
    it('New post', async () => {
      const id = await post();

      expect(await bellOf(juan)).toEqual(['Water interruption on Friday']);
      expect(await newCount(juan)).toBe(1);
      expect((await list(juan)).items).toMatchObject([{ id, isNew: true }]);
      // The admin who wrote it has seen it.
      expect(await newCount(maria)).toBe(0);
      expect(await newCount(carlo)).toBe(1);
    });

    it('News of a post that is gone', async () => {
      const deleted = await post({ title: 'Pool closed on Monday' });
      const endedByHand = await post({ title: 'Clean-up day' });
      await post({ title: 'Still here' });
      const past = yesterday();
      clockAt(past, 12);
      await post({ title: 'Ends yesterday', endsOn: past });
      vi.useRealTimers();

      await remove(deleted);
      await end(endedByHand);

      expect(await bellOf(juan)).toEqual(['Still here']);
      const { body } = await testApp.send('GET', 'notifications/new-count', juan);
      expect(body).toEqual({ count: 1 });
    });

    it('No posts yet', async () => {
      expect(await list(juan)).toMatchObject({ items: [], total: 0 });
      expect(await list(maria)).toMatchObject({ items: [], total: 0 });
      expect(await list(maria, '?part=ended')).toMatchObject({ items: [], total: 0 });
    });

    it('Many posts', async () => {
      const ids: number[] = [];
      for (let number = 1; number <= 25; number += 1) {
        ids.push(await post({ title: `Post ${String(number)}` }));
      }
      await pin(ids[4] ?? 0);

      const first = await list(juan);
      const second = await list(juan, '?page=2');
      const third = await list(juan, '?page=3');

      expect(first.total).toBe(25);
      expect(first.items.map(({ title }) => title)).toEqual([
        'Post 5',
        ...[25, 24, 23, 22, 21, 20, 19, 18, 17].map((number) => `Post ${String(number)}`),
      ]);
      expect(first.items[0]?.isPinned).toBe(true);
      expect(second.items.map(({ title }) => title)).toEqual(
        [16, 15, 14, 13, 12, 11, 10, 9, 8, 7].map((number) => `Post ${String(number)}`),
      );
      expect(third.items.map(({ title }) => title)).toEqual(
        [6, 4, 3, 2, 1].map((number) => `Post ${String(number)}`),
      );
    });

    it('Search: finds posts by words of the title or the text, and only those the reader may see', async () => {
      await post({ title: 'No water on Saturday', text: 'The main line is repaired.' });
      await post({
        title: 'General assembly',
        text: 'Bring your own WATER.',
        audience: 'residents',
      });
      const old = await post({ title: 'Water tank cleaned', text: 'Done.' });
      await end(old);
      await post({ title: 'The pool is closed', text: '100% sure.' });
      await send({ title: 'Water in Riverside' }, liza);

      expect(await titles(juan, '?search=water')).toEqual([
        'General assembly',
        'No water on Saturday',
      ]);
      expect(await titles(rico, '?search=water')).toEqual(['No water on Saturday']);
      expect(await titles(juan, '?search=line%20WATER')).toEqual(['No water on Saturday']);
      expect(await titles(maria, '?part=ended&search=water')).toEqual(['Water tank cleaned']);
      expect(await titles(juan, '?search=%25')).toEqual(['The pool is closed']);
      expect(await list(juan, '?search=elevator')).toMatchObject({ items: [], total: 0 });
      // What someone looks for stays between them and the list.
      expect(JSON.stringify(testApp.logged)).not.toMatch(/elevator/);
    });

    it('Search: counts only what was listed as seen, and refuses a text that is too long', async () => {
      await post({ title: 'No water on Saturday' });
      await post({ title: 'The pool is closed', text: 'Until Thursday.' });

      await list(juan, '?search=water');

      expect(await newCount(juan)).toBe(1);
      const long = await testApp.send('GET', `announcements?search=${'a'.repeat(101)}`, {
        cookie: juan.cookie,
      });
      expect(long.status).toBe(400);
    });

    it('Seen', async () => {
      const id = await post();
      await list(juan);

      expect((await list(juan)).items).toMatchObject([{ id, isNew: false }]);
      expect(await newCount(juan)).toBe(0);
      // Ana has not opened anything yet.
      expect(await newCount(ana)).toBe(1);
      expect((await read(ana, id)).isNew).toBe(true);
      expect(await newCount(ana)).toBe(0);
    });

    it('Posts from before someone joined', async () => {
      const before = await post({ title: 'From before' });
      const ben = await signedInAs(testDatabase, testApp.auth, {
        name: 'Ben Santos',
        role: 'hoa_member',
        hoaId: greenfield.hoaId,
        lotId,
      });
      const after = await post({ title: 'From after' });

      expect(await newCount(ben)).toBe(1);
      expect((await list(ben)).items).toMatchObject([
        { id: after, isNew: true },
        { id: before, isNew: false },
      ]);
      expect(await bellOf(ben)).toEqual(['From after']);
    });
  });

  describe('end date', () => {
    it('Last hour of the end date, and Day after the end date', async () => {
      const [past, present] = [yesterday(), today()];
      clockAt(past, 9);
      const id = await post({ endsOn: past });
      await pin(id);

      clockAt(past, 23);
      expect(await titles(juan)).toEqual(['Water interruption on Friday']);
      expect(await titles(rico)).toEqual(['Water interruption on Friday']);
      expect((await open(juan, id)).status).toBe(200);
      expect(await titles(maria, '?part=ended')).toEqual([]);

      clockAt(present, 0);
      expect(await titles(juan)).toEqual([]);
      expect(await titles(rico)).toEqual([]);
      expect((await open(juan, id)).status).toBe(404);
      expect((await open(juan, id, '/photo')).status).toBe(404);
      expect(await newCount(ana)).toBe(0);
      expect(await titles(maria)).toEqual([]);
      const ended = await list(maria, '?part=ended');
      // Pinned post ends: nothing is first because of a pin.
      expect(ended.items).toMatchObject([
        { id, isPinned: false, admin: { hasEnded: true, endDatePassed: true, endedOn: null } },
      ]);
      expect((await read(maria, id)).admin?.hasEnded).toBe(true);
    });

    it('Pinned post ends', async () => {
      const [past, present] = [yesterday(), today()];
      clockAt(past, 9);
      const pinned = await post({ title: 'Pinned until yesterday', endsOn: past });
      await pin(pinned);
      const other = await post({ title: 'Stays' });

      clockAt(present, 1);

      expect((await list(juan)).items).toMatchObject([{ id: other, isPinned: false }]);
      expect((await list(maria)).items).toMatchObject([{ id: other, isPinned: false }]);
    });

    it('Ended by hand', async () => {
      const none = await post({ title: 'No end date' });
      const later = await post({ title: 'Ends later', endsOn: '2999-12-31' });

      expect((await end(none)).status).toBe(204);
      expect((await end(later)).status).toBe(204);
      // Ending it again changes nothing, and is not recorded twice.
      expect((await end(none)).status).toBe(204);

      expect(await titles(juan)).toEqual([]);
      expect(await titles(rico)).toEqual([]);
      expect((await open(juan, none)).status).toBe(404);
      expect(await titles(maria)).toEqual([]);
      expect(await titles(maria, '?part=ended')).toEqual(['Ends later', 'No end date']);
      expect((await audit()).slice(2)).toEqual([
        { action: 'announcement_ended', actorAccountId: maria.accountId, targetId: none },
        { action: 'announcement_ended', actorAccountId: maria.accountId, targetId: later },
      ]);
      expect(await list(juan, '?part=ended').catch(() => 'refused')).toBe('refused');
    });

    it('Shown again', async () => {
      const byDate = await post({ title: 'With a new date' });
      const withNone = await post({ title: 'With no date' });
      const byButton = await post({ title: 'By the button' });
      for (const id of [byDate, withNone, byButton]) {
        await end(id);
      }

      expect(
        (await edit(byDate, { ...same, title: 'With a new date', endsOn: today() })).status,
      ).toBe(204);
      expect((await edit(withNone, { ...same, title: 'With no date', endsOn: '' })).status).toBe(
        204,
      );
      expect((await showAgain(byButton, carlo)).status).toBe(204);

      expect(await titles(juan)).toEqual(['By the button', 'With no date', 'With a new date']);
      expect(await titles(maria, '?part=ended')).toEqual([]);
      expect((await audit()).at(-1)).toEqual({
        action: 'announcement_shown_again',
        actorAccountId: carlo.accountId,
        targetId: byButton,
      });
    });

    it('End date in the past', async () => {
      const refused = await send({ endsOn: yesterday() });
      expect(refused.status).toBe(400);
      expect(problemsOf(refused.body)).toEqual([
        { field: 'endsOn', message: 'Choose today or later.' },
      ]);
      expect(await stored()).toEqual([]);

      const id = await post({ endsOn: today() });
      const edited = await edit(id, { ...same, endsOn: yesterday() });
      expect(edited.status).toBe(400);
      expect(problemsOf(edited.body)).toEqual([
        { field: 'endsOn', message: 'Choose today or later.' },
      ]);
      expect((await read(juan, id)).endsOn).toBe(today());
    });

    it('Typo fixed in an ended post', async () => {
      const past = yesterday();
      clockAt(past, 9);
      const id = await post({ endsOn: past });
      vi.useRealTimers();

      const { status } = await edit(id, { ...same, endsOn: yesterday() });

      expect(status).toBe(204);
      expect(await titles(juan)).toEqual([]);
      expect((await list(maria, '?part=ended')).items).toMatchObject([
        { id, text: same.text, endsOn: yesterday() },
      ]);
      // The button cannot show it again while its end date has passed.
      expect((await showAgain(id)).status).toBe(400);
    });
  });

  describe('pinned announcement', () => {
    it('Pinning another one, and Pinning is recorded', async () => {
      const first = await post({ title: 'First' });
      const second = await post({ title: 'Second' });
      const third = await post({ title: 'Third' });

      await pin(first);
      await pin(third, true, carlo);
      // Pinning what is pinned already changes nothing, and is not recorded again.
      await pin(third);

      expect((await list(juan)).items).toMatchObject([
        { id: third, isPinned: true },
        { id: second, isPinned: false },
        { id: first, isPinned: false },
      ]);

      await pin(third, false);

      expect((await list(juan)).items.map(({ isPinned }) => isPinned)).toEqual([
        false,
        false,
        false,
      ]);
      expect((await audit()).slice(3)).toEqual([
        { action: 'announcement_pinned', actorAccountId: maria.accountId, targetId: first },
        { action: 'announcement_pinned', actorAccountId: carlo.accountId, targetId: third },
        { action: 'announcement_unpinned', actorAccountId: maria.accountId, targetId: third },
      ]);
    });

    it('Two admins pin at once', async () => {
      const first = await post({ title: 'First' });
      const second = await post({ title: 'Second' });

      const answers = await Promise.all([pin(first, true, maria), pin(second, true, carlo)]);

      expect(answers.map(({ status }) => status)).toEqual([204, 204]);
      expect((await stored()).filter(({ isPinned }) => isPinned)).toHaveLength(1);
    });

    it('Member tries to pin', async () => {
      const id = await post();

      for (const person of [juan, rico]) {
        expect((await pin(id, true, person)).status).toBe(403);
      }
      expect(await stored()).toMatchObject([{ isPinned: false }]);
    });
  });

  describe('changing and deleting', () => {
    it('Edited post', async () => {
      const id = await post({ important: 'true' });
      await testApp.announcementEmailsTried();
      testApp.emails.sent.length = 0;

      const { status } = await edit(id, { ...same, endsOn: '' }, carlo);
      await testApp.announcementEmailsTried();

      expect(status).toBe(204);
      const edited = await read(juan, id);
      expect(edited.text).toBe('Now from 10 AM to 2 PM.');
      expect(edited.editedOn).toBe(today());
      expect((await audit()).at(-1)).toEqual({
        action: 'announcement_edited',
        actorAccountId: carlo.accountId,
        targetId: id,
      });
      // Edited: no second email, and nobody is told again.
      expect(testApp.emails.sent).toEqual([]);
      expect(await told(juan.accountId)).toBe(1);
    });

    it('Edit tries to turn Important on or off', async () => {
      const id = await post();

      const { status } = await edit(id, { ...same, endsOn: '', important: 'true' });
      await testApp.announcementEmailsTried();

      expect(status).toBe(400);
      expect(await stored()).toMatchObject([{ isImportant: false, text: postFields().text }]);
      expect(testApp.emails.sent).toEqual([]);
    });

    it('Two admins edit the same post', async () => {
      const id = await post();

      await edit(id, { ...same, text: 'The first text.', endsOn: '' }, maria);
      await edit(id, { ...same, text: 'The second text.', endsOn: '' }, carlo);

      expect((await read(juan, id)).text).toBe('The second text.');
      expect((await audit()).slice(1)).toEqual([
        { action: 'announcement_edited', actorAccountId: maria.accountId, targetId: id },
        { action: 'announcement_edited', actorAccountId: carlo.accountId, targetId: id },
      ]);
    });

    it('Deleted post', async () => {
      const id = await post();
      await list(juan);
      await list(rico);

      expect((await remove(id, carlo)).status).toBe(204);

      for (const person of [juan, rico, maria, carlo]) {
        expect(await titles(person)).toEqual([]);
        expect((await open(person, id)).status).toBe(404);
        expect((await open(person, id, '/photo')).status).toBe(404);
      }
      expect(await titles(maria, '?part=ended')).toEqual([]);
      expect(await bellOf(juan)).toEqual([]);
      expect(await testDatabase.across((tx) => tx.$count(announcementViews))).toBe(0);
      expect(await testDatabase.across((tx) => tx.$count(notifications))).toBe(0);
      expect((await audit()).at(-1)).toEqual({
        action: 'announcement_deleted',
        actorAccountId: carlo.accountId,
        targetId: id,
      });
    });

    it('Post of another HOA', async () => {
      const id = await post();

      expect((await edit(id, { ...same, endsOn: '' }, liza)).status).toBe(404);
      expect((await pin(id, true, liza)).status).toBe(404);
      expect((await end(id, liza)).status).toBe(404);
      expect((await showAgain(id, liza)).status).toBe(404);
      expect((await remove(id, liza)).status).toBe(404);

      expect(await stored()).toMatchObject([
        { id, text: postFields().text, isPinned: false, endedAt: null },
      ]);
      expect(await audit(riverside.hoaId)).toEqual([]);
    });

    it('Member or guard tries to change a post', async () => {
      const id = await post();

      for (const person of [juan, rico]) {
        expect((await edit(id, { ...same, endsOn: '' }, person)).status).toBe(403);
        expect((await end(id, person)).status).toBe(403);
        expect((await showAgain(id, person)).status).toBe(403);
        expect((await remove(id, person)).status).toBe(403);
      }
      expect(await stored()).toMatchObject([{ id, text: postFields().text, endedAt: null }]);
    });

    it('Product Owner or Estate Admin tries to change a post', async () => {
      const id = await post();

      for (const person of [sam, elena]) {
        expect((await edit(id, { ...same, endsOn: '' }, person)).status).toBe(refusalOf(person));
        expect((await pin(id, true, person)).status).toBe(refusalOf(person));
        expect((await end(id, person)).status).toBe(refusalOf(person));
        expect((await remove(id, person)).status).toBe(refusalOf(person));
      }
      expect(await stored()).toMatchObject([
        { id, text: postFields().text, isPinned: false, endedAt: null },
      ]);
    });
  });

  describe('how many have seen it', () => {
    it('Count, and Someone who has seen it is removed', async () => {
      const everyone = await post({ title: 'For everyone' });
      const residents = await post({ title: 'For residents', audience: 'residents' });
      await list(juan);
      await list(rico);

      const counts = async () =>
        (await list(carlo)).items.map(({ id, admin }) => [
          id,
          admin?.seenBy?.seen,
          admin?.seenBy?.readers,
        ]);
      // Maria wrote them. Carlo sees them now, which counts from the next look on.
      expect(await counts()).toEqual([
        [residents, 2, 4],
        [everyone, 3, 5],
      ]);

      await testApp.send(
        'POST',
        `members/${String(await membershipIdOf(testDatabase, juan.accountId))}/remove`,
        maria,
      );

      expect(await counts()).toEqual([
        [residents, 2, 3],
        [everyone, 3, 4],
      ]);
      expect(
        await testDatabase.across((tx) =>
          tx.$count(announcementViews, eq(announcementViews.accountId, juan.accountId)),
        ),
      ).toBe(0);
    });

    it('Member asks for the count', async () => {
      const id = await post();

      for (const person of [juan, rico]) {
        expect((await read(person, id)).admin).toBeUndefined();
        expect((await list(person)).items[0]?.admin).toBeUndefined();
        expect(await list(person, '?part=ended').catch(() => 'refused')).toBe('refused');
      }
    });

    it('No names', async () => {
      const id = await post();
      await list(juan);
      await list(rico);

      const answers = [
        await read(maria, id),
        await list(maria),
        postList.parse(
          (await testApp.send('GET', `hoas/${String(greenfield.hoaId)}/announcements`, sam)).body,
        ),
      ];

      // `postView` is strict: an answer with anything more than a count would not parse.
      for (const name of ['Juan', 'Rico', 'Cruz', 'Santos']) {
        expect(JSON.stringify(answers)).not.toContain(name);
      }
    });
  });

  describe('support view', () => {
    it('Product Owner reads', async () => {
      const showing = await post({ title: 'Showing' });
      const ended = await post({ title: 'Ended', audience: 'residents' });
      await end(ended);
      await turnAnnouncements(testDatabase, greenfield.hoaId, false);

      const { status, body } = await support(greenfield.hoaId);

      expect(status).toBe(200);
      expect(postList.parse(body).items).toMatchObject([
        { id: ended, title: 'Ended', isNew: false, admin: { hasEnded: true } },
        { id: showing, title: 'Showing', admin: { hasEnded: false, postedBy: 'Maria Lim' } },
      ]);
      expect((await audit()).at(-1)).toEqual({
        action: 'support_announcements_viewed',
        actorAccountId: sam.accountId,
        targetId: greenfield.hoaId,
      });
      // A look marks nothing as seen.
      expect(
        await testDatabase.across((tx) =>
          tx.$count(announcementViews, eq(announcementViews.accountId, sam.accountId)),
        ),
      ).toBe(0);
      for (const person of [maria, juan, rico, elena]) {
        expect((await support(greenfield.hoaId, person)).status).toBe(refusalOf(person));
      }
      expect((await support(999_999)).status).toBe(404);
    });

    it('Product Owner tries to post', async () => {
      expect((await send({}, sam)).status).toBe(403);
      const sent = await testApp.send('POST', `hoas/${String(greenfield.hoaId)}/announcements`, {
        cookie: sam.cookie,
        body: formOf(postFields()),
      });

      expect(sent.status).toBe(404);
      expect(await stored()).toEqual([]);
    });
  });
});
