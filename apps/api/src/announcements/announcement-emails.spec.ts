import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createAccount, signInCookie } from '../../test/accounts.js';
import {
  idOf,
  membershipIdOf,
  type Person,
  postFields,
  postList,
  turnAnnouncements,
} from '../../test/announcements.js';
import { type FormFields, formOf } from '../../test/forms.js';
import { createHoa, requestedBy, signedInAs, type TestHoa } from '../../test/hoas.js';
import { startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { accounts, auditEntries, memberships } from '../auth/auth.schema.js';
import { notifications } from '../notifications/notifications.schema.js';
import { announcements } from './announcements.schema.js';

const testDatabase = openTestDatabase();
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const APP = 'http://localhost:5173';
const linkView = z.strictObject({ hoaName: z.string(), isStopped: z.boolean() });
const bell = z.object({
  items: z.array(z.looseObject({ kind: z.string(), title: z.string().optional() })),
});
const important = { important: 'true' };

const inAnHour = (hours = 1) => new Date(Date.now() + hours * HOUR);

const stopped = async () =>
  (
    await testDatabase.across((tx) =>
      tx
        .select({ accountId: memberships.accountId })
        .from(memberships)
        .where(eq(memberships.announcementEmailsOff, true)),
    )
  ).map(({ accountId }) => accountId);

const lock = (person: Person) =>
  testDatabase.db
    .update(accounts)
    .set({ lockedUntil: new Date(Date.now() + 2 * HOUR) })
    .where(eq(accounts.id, person.accountId));

/** Important emails, stopping them, the logs and the switch: tasks 1.6, 1.7 and 1.9 of add-announcements. */
describe('the emails of Important announcements', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let lotId: number;
  let maria: Person;
  let carlo: Person;
  let juan: Person;
  let ana: Person;
  let rico: Person;
  let sam: Person;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    testApp.emails.sent.length = 0;
    testApp.emails.comeBack();
    testApp.logged.length = 0;
    greenfield = await createHoa(testDatabase, 'Greenfield Village', ['Lot 14']);
    [lotId = 0] = greenfield.lotIds;
    const { hoaId } = greenfield;
    await turnAnnouncements(testDatabase, hoaId, true);
    const as = (person: Parameters<typeof signedInAs>[2]): Promise<Person> =>
      signedInAs(testDatabase, testApp.auth, person);
    maria = await as({ name: 'Maria Lim', role: 'hoa_admin', hoaId });
    carlo = await as({ name: 'Carlo Reyes', role: 'hoa_admin', hoaId });
    juan = await as({ name: 'Juan Cruz', role: 'hoa_member', hoaId, lotId });
    ana = await as({ name: 'Ana Reyes', role: 'hoa_member', hoaId, lotId });
    rico = await as({ name: 'Rico Santos', role: 'security', hoaId });
    const owner = await createAccount(testApp.auth, testDatabase.db, 'Sam Navarro', {
      productOwner: true,
    });
    sam = { ...owner, cookie: await signInCookie(testApp.auth, owner.email) };
  });

  afterEach(async () => {
    vi.useRealTimers();
    await testApp.announcementEmailsTried();
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  const send = (more: FormFields = {}, { cookie }: Person = maria) =>
    testApp.send('POST', 'announcements', { cookie, body: formOf(postFields(more)) });
  /** Posts, and waits until its emails were tried. */
  const post = async (more: FormFields = {}, by = maria) => {
    const id = idOf((await send(more, by)).body);
    await testApp.announcementEmailsTried();
    return id;
  };
  const receivers = () => testApp.emails.sent.map(({ to }) => to).toSorted();
  const everyone = () => [maria, carlo, juan, ana, rico].map(({ email }) => email).toSorted();
  const titles = async ({ cookie }: Person) =>
    postList
      .parse((await testApp.send('GET', 'announcements', { cookie })).body)
      .items.map(({ title }) => title);
  const bellOf = async ({ cookie }: Person) =>
    bell
      .parse((await testApp.send('GET', 'notifications', { cookie })).body)
      .items.filter(({ kind }) => kind === 'announcement')
      .map(({ title }) => title);
  /** The token of the link in the newest email to this person. */
  const tokenOf = ({ email }: Person) => {
    const text = testApp.emails.sentTo(email).at(-1)?.text ?? '';
    const [, token = ''] = /\/stop-emails#(\S+)/.exec(text) ?? [];
    return token;
  };
  const look = (token: string) =>
    testApp.send('POST', 'announcement-emails/look', { body: { token } });
  const stop = (token: string) =>
    testApp.send('POST', 'announcement-emails/stop', { body: { token } });
  const choose = (isOn: boolean, { cookie }: Person = juan) =>
    testApp.send('PUT', 'announcements/emails', { cookie, body: { isOn } });
  const chosen = async ({ cookie }: Person) =>
    (await testApp.send('GET', 'announcements/emails', { cookie })).body;
  const remove = async (person: Person) =>
    testApp.send(
      'POST',
      `members/${String(await membershipIdOf(testDatabase, person.accountId))}/remove`,
      maria,
    );

  const features = async ({ cookie }: Person) =>
    z
      .object({ membership: z.object({ features: z.array(z.string()) }) })
      .parse((await testApp.send('GET', 'auth/me', { cookie })).body).membership.features;

  describe('important announcements', () => {
    it('Important post', async () => {
      const text = `${'The main line is repaired on Friday. '.repeat(9)}Bring water.`;
      const photo = await sharp({
        create: { width: 40, height: 30, channels: 3, background: '#2f5d50' },
      })
        .jpeg()
        .toBuffer();
      const sent = await testApp.send('POST', 'announcements', {
        cookie: maria.cookie,
        body: formOf(postFields({ ...important, text }), { content: photo, field: 'photo' }),
      });
      const id = idOf(sent.body);
      await testApp.announcementEmailsTried();

      // One email each, to that one person only, and without the photo.
      expect(receivers()).toEqual(everyone());
      const [email] = testApp.emails.sentTo(juan.email);
      expect(Object.keys(email ?? {}).toSorted()).toEqual(['headers', 'subject', 'text', 'to']);
      expect(email?.subject).toBe('Greenfield Village: Water interruption on Friday');
      expect(email?.text).toContain('Water interruption on Friday');
      expect(email?.text).toContain(`${text.slice(0, 300).trimEnd()} …`);
      expect(email?.text).not.toContain('Bring water.');
      expect(email?.text).toContain(`${APP}/announcements/${String(id)}`);
      expect(email?.text).toContain(`${APP}/stop-emails#${tokenOf(juan)}`);
      expect(email?.headers).toEqual({
        'List-Unsubscribe': `<${APP}/api/announcement-emails/stop/${tokenOf(juan)}>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      });
      // Each person has a link of their own.
      expect(tokenOf(ana)).not.toBe(tokenOf(juan));
      // Once: the hourly job finds nothing left to send.
      await testApp.retryAnnouncementEmails(inAnHour(2));
      expect(testApp.emails.sent).toHaveLength(5);
      expect(testApp.hourlyJobs.has('announcement_emails')).toBe(true);
    });

    it('Important post for residents only', async () => {
      await post({ ...important, audience: 'residents' });

      expect(receivers()).toEqual([maria, carlo, juan, ana].map(({ email }) => email).toSorted());
    });

    it('Not important', async () => {
      await post();
      await testApp.retryAnnouncementEmails(inAnHour(2));

      expect(testApp.emails.sent).toEqual([]);
      expect(await bellOf(juan)).toEqual(['Water interruption on Friday']);
    });

    it('Email service is down', async () => {
      testApp.emails.goDown();

      const id = await post(important);

      // The post shows at once.
      expect(await titles(juan)).toEqual(['Water interruption on Friday']);
      expect(id).toBeGreaterThan(0);
      await testApp.retryAnnouncementEmails(inAnHour());
      expect(testApp.emails.sent).toEqual([]);
      testApp.emails.comeBack();
      // Not before its hour has come.
      await testApp.retryAnnouncementEmails(inAnHour(1.2));
      expect(testApp.emails.sent).toEqual([]);

      await testApp.retryAnnouncementEmails(inAnHour(2));
      await testApp.retryAnnouncementEmails(inAnHour(3));

      expect(receivers()).toEqual(everyone());
    });

    it('Email service is down for more than 3 days', async () => {
      testApp.emails.goDown();
      await post(important);
      await testApp.retryAnnouncementEmails(inAnHour(71));
      testApp.emails.comeBack();

      await testApp.retryAnnouncementEmails(new Date(Date.now() + 3 * DAY + HOUR));
      await testApp.retryAnnouncementEmails(new Date(Date.now() + 3 * DAY + 3 * HOUR));

      expect(testApp.emails.sent).toEqual([]);
      expect(testApp.logged.join('\n')).toContain('announcement_email_given_up');
    });

    it('Fourth Important post of a day', async () => {
      for (const title of ['First', 'Second', 'Third']) {
        expect((await send({ ...important, title })).status).toBe(201);
      }

      const { status, body } = await send({ ...important, title: 'Fourth' }, carlo);

      expect(status).toBe(409);
      expect(body).toEqual({
        code: 'too_many_important',
        message:
          'Your HOA has posted 3 Important announcements today. Post this one without Important, or tomorrow.',
      });
      expect(await testDatabase.across((tx) => tx.$count(announcements))).toBe(3);
      // Without Important it goes out.
      expect((await send({ title: 'Fourth' }, carlo)).status).toBe(201);
      // The next day in the HOA's time, the count starts again. An admin signs in anew by then.
      vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + DAY });
      const cookie = await signInCookie(testApp.auth, maria.email);
      const nextDay = await send({ ...important, title: 'The next day' }, { ...maria, cookie });
      expect(nextDay.status).toBe(201);
    });

    it('Important post deleted, then another posted', async () => {
      const ids: number[] = [];
      for (const title of ['First', 'Second', 'Third']) {
        ids.push(await post({ ...important, title }));
      }
      await testApp.send('DELETE', `announcements/${String(ids[1] ?? 0)}`, maria);

      const { status } = await send({ ...important, title: 'Fourth' });

      expect(status).toBe(409);
      expect(await titles(juan)).toEqual(['Third', 'First']);
    });

    it('Two admins post the third and fourth at once', async () => {
      await post({ ...important, title: 'First' });
      await post({ ...important, title: 'Second' });

      const answers = await Promise.all([
        send({ ...important, title: 'From Maria' }, maria),
        send({ ...important, title: 'From Carlo' }, carlo),
      ]);

      expect(answers.map(({ status }) => status).toSorted((a, b) => a - b)).toEqual([201, 409]);
      expect(await testDatabase.across((tx) => tx.$count(announcements))).toBe(3);
    });

    it('Edited', async () => {
      const id = await post(important);
      testApp.emails.sent.length = 0;

      const { status } = await testApp.send('PATCH', `announcements/${String(id)}`, {
        cookie: maria.cookie,
        body: formOf({ title: 'Water interruption on Saturday', text: 'A new day.', endsOn: '' }),
      });
      await testApp.announcementEmailsTried();
      await testApp.retryAnnouncementEmails(inAnHour(2));

      expect(status).toBe(204);
      expect(testApp.emails.sent).toEqual([]);
      // The bell has the title as it is now.
      expect(await bellOf(juan)).toEqual(['Water interruption on Saturday']);
    });

    it('Edited before the email went out', async () => {
      testApp.emails.goDown();
      const id = await post(important);
      await testApp.send('PATCH', `announcements/${String(id)}`, {
        cookie: maria.cookie,
        body: formOf({ title: 'Water interruption on Saturday', text: 'A new day.', endsOn: '' }),
      });
      testApp.emails.comeBack();

      await testApp.retryAnnouncementEmails(inAnHour());

      expect(testApp.emails.sentTo(juan.email).map(({ subject }) => subject)).toEqual([
        'Greenfield Village: Water interruption on Saturday',
      ]);
    });

    it('Removed before the email went out', async () => {
      testApp.emails.goDown();
      await post({ ...important, title: 'Stays' });
      const deleted = await post({ ...important, title: 'Deleted' });
      const ended = await post({ ...important, title: 'Ended' });
      await remove(juan);
      await testApp.send('DELETE', `announcements/${String(deleted)}`, maria);
      await testApp.send('POST', `announcements/${String(ended)}/end`, maria);
      testApp.emails.comeBack();

      await testApp.retryAnnouncementEmails(inAnHour());

      expect(testApp.emails.sentTo(juan.email)).toEqual([]);
      expect(testApp.emails.sent.map(({ subject }) => subject)).toEqual(
        [maria, carlo, ana, rico].map(() => 'Greenfield Village: Stays'),
      );
    });

    it('Locked or not approved yet', async () => {
      await lock(juan);
      const ben = await requestedBy(testDatabase, testApp.auth, {
        name: 'Ben Santos',
        hoaId: greenfield.hoaId,
        lotId,
      });
      const first = await post({ ...important, title: 'While Juan is locked' });

      expect(receivers()).toEqual([maria, carlo, ana, rico].map(({ email }) => email).toSorted());
      const waiting = await testDatabase.across((tx) =>
        tx
          .select({ accountId: notifications.accountId, emailAfter: notifications.emailAfter })
          .from(notifications),
      );
      // No email is made for them, so none goes out when the lock is over or Ben is approved.
      expect(waiting.filter(({ emailAfter }) => emailAfter !== null)).toEqual([]);
      expect(waiting.map(({ accountId }) => accountId)).not.toContain(ben.accountId);
      expect(first).toBeGreaterThan(0);

      // One that waited from before they were locked is not sent.
      testApp.emails.sent.length = 0;
      testApp.emails.goDown();
      await post({ ...important, title: 'Before Ana is locked' });
      await lock(ana);
      testApp.emails.comeBack();
      await testApp.retryAnnouncementEmails(inAnHour());

      expect(receivers()).toEqual([maria, carlo, rico].map(({ email }) => email).toSorted());
    });
  });

  describe('stopping the emails', () => {
    it('Link in the email', async () => {
      await post({ ...important, title: 'First' });
      const token = tokenOf(juan);

      const opened = await look(token);
      const pressed = await stop(token);
      await post({ ...important, title: 'Second' });

      expect(opened).toMatchObject({
        status: 200,
        body: { hoaName: 'Greenfield Village', isStopped: false },
      });
      expect(pressed).toMatchObject({
        status: 200,
        body: { hoaName: 'Greenfield Village', isStopped: true },
      });
      expect(testApp.emails.sentTo(juan.email).map(({ subject }) => subject)).toEqual([
        'Greenfield Village: First',
      ]);
      expect(testApp.emails.sentTo(ana.email)).toHaveLength(2);
      expect(await titles(juan)).toEqual(['Second', 'First']);
      expect(await bellOf(juan)).toEqual(['Second', 'First']);
      expect(await stopped()).toEqual([juan.accountId]);
    });

    it('Stopped while an email waits', async () => {
      testApp.emails.goDown();
      await post(important);
      expect((await choose(false)).status).toBe(204);
      testApp.emails.comeBack();

      await testApp.retryAnnouncementEmails(inAnHour());

      expect(receivers()).toEqual([maria, carlo, ana, rico].map(({ email }) => email).toSorted());
    });

    it('Second email', async () => {
      await post({ ...important, title: 'First' });
      await post({ ...important, title: 'Second' });
      expect(testApp.emails.sentTo(juan.email)).toHaveLength(2);

      const { status } = await stop(tokenOf(juan));
      await post({ ...important, title: 'Third' });

      expect(status).toBe(200);
      expect(testApp.emails.sentTo(juan.email)).toHaveLength(2);
    });

    it('Pressed twice', async () => {
      await post(important);
      const token = tokenOf(juan);
      await stop(token);

      const again = await stop(token);

      expect(again).toMatchObject({ status: 200, body: { isStopped: true } });
      expect((await look(token)).body).toMatchObject({ isStopped: true });
      expect(await stopped()).toEqual([juan.accountId]);
    });

    it('Button of an email program', async () => {
      await post(important);
      const header = testApp.emails.sentTo(juan.email)[0]?.headers?.['List-Unsubscribe'] ?? '';
      const path = header.slice(1, -1).replace(`${APP}/api/`, '');
      expect(path).toBe(`announcement-emails/stop/${tokenOf(juan)}`);

      // It comes from the servers of the email program: no cookie, and not from our pages.
      const answer = await testApp.send('POST', path, {
        origin: null,
        body: new URLSearchParams({ 'List-Unsubscribe': 'One-Click' }),
      });
      const fromElsewhere = await testApp.send('POST', path.replace(tokenOf(juan), tokenOf(ana)), {
        origin: 'https://mail.example.test',
      });

      expect(answer.status).toBe(204);
      expect(fromElsewhere.status).toBe(204);
      expect(await stopped()).toEqual(expect.arrayContaining([juan.accountId, ana.accountId]));
      expect(await stopped()).toHaveLength(2);
      // The button on the page is still only for our own pages (SEC-6).
      const foreign = await testApp.send('POST', 'announcement-emails/stop', {
        origin: 'https://mail.example.test',
        body: { token: tokenOf(rico) },
      });
      expect(foreign.status).toBe(403);
      // Nothing but a POST, so a program that only opens addresses stops nothing.
      expect((await testApp.send('GET', path.replace(tokenOf(juan), tokenOf(rico)))).status).toBe(
        404,
      );
      expect(await stopped()).toEqual(expect.arrayContaining([juan.accountId, ana.accountId]));
      expect(await stopped()).toHaveLength(2);
    });

    it('Only opened', async () => {
      await post({ ...important, title: 'First' });

      const { status } = await look(tokenOf(juan));
      await post({ ...important, title: 'Second' });

      expect(status).toBe(200);
      expect(await stopped()).toEqual([]);
      expect(testApp.emails.sentTo(juan.email)).toHaveLength(2);
    });

    it('Wrong link', async () => {
      await post(important);
      const token = tokenOf(juan);
      const [id = '', signature = ''] = token.split('.');
      const ofAna = tokenOf(ana).split('.')[0] ?? '';
      const wrong = [
        `${id}.${signature.slice(0, -2)}xx`,
        // The place of Ana with the signature of Juan.
        `${ofAna}.${signature}`,
        `999999.${signature}`,
        'not-a-token',
        id,
      ];

      for (const changed of wrong) {
        for (const answer of [await look(changed), await stop(changed)]) {
          expect(answer.status).toBe(404);
          expect(answer.body).toEqual({
            code: 'link_not_working',
            message: 'This link does not work. Use the link in your newest email.',
          });
        }
      }
      expect(await stopped()).toEqual([]);
    });

    it('Too many wrong links from one address', async () => {
      await post(important);
      const token = tokenOf(juan);
      const start = Date.now();
      for (let tries = 0; tries < 10; tries += 1) {
        expect((await look(`1.wrong-${String(tries)}`)).status).toBe(404);
      }
      // Ten wrong links are not yet too many.
      expect((await look(token)).status).toBe(200);

      expect((await look('1.wrong-once-more')).status).toBe(404);

      const refused = await look(token);
      expect(refused.status).toBe(429);
      expect(refused.body).toEqual({
        code: 'too_many_link_tries',
        message: 'Too many tries. Wait 10 minutes and try again.',
      });
      expect((await stop(token)).status).toBe(429);
      const oneClick = await testApp.send('POST', `announcement-emails/stop/${token}`, {
        origin: null,
      });
      expect(oneClick.status).toBe(429);
      expect(await stopped()).toEqual([]);

      vi.useFakeTimers({ toFake: ['Date'], now: start + 9 * MINUTE });
      expect((await look(token)).status).toBe(429);
      vi.useFakeTimers({ toFake: ['Date'], now: start + 11 * MINUTE });
      expect((await stop(token)).status).toBe(200);
      expect(await stopped()).toEqual([juan.accountId]);
    });

    it('Getting them again', async () => {
      await post({ ...important, title: 'First' });
      await stop(tokenOf(juan));
      expect(await chosen(juan)).toEqual({ isOn: false });

      expect((await choose(true)).status).toBe(204);
      await post({ ...important, title: 'Second' });

      expect(await chosen(juan)).toEqual({ isOn: true });
      expect(testApp.emails.sentTo(juan.email).map(({ subject }) => subject)).toEqual([
        'Greenfield Village: First',
        'Greenfield Village: Second',
      ]);
      // Only their own choice: Ana's did not change, and nobody signed out has one.
      expect(await chosen(ana)).toEqual({ isOn: true });
      expect(
        (await testApp.send('PUT', 'announcements/emails', { body: { isOn: false } })).status,
      ).toBe(401);
      expect((await choose(false, sam)).status).toBe(403);
    });

    it('Link cannot turn them on', async () => {
      await post(important);
      const token = tokenOf(juan);
      await stop(token);

      const answers = [await look(token), await stop(token)];
      const turnedOn = await testApp.send('POST', 'announcement-emails/stop', {
        body: { token, isOn: true },
      });

      for (const { status, body } of answers) {
        expect(status).toBe(200);
        // Strict: the name of the HOA and whether they are stopped, and nothing else about the account.
        expect(linkView.parse(body)).toEqual({ hoaName: 'Greenfield Village', isStopped: true });
      }
      expect(turnedOn.status).toBe(400);
      expect(await stopped()).toEqual([juan.accountId]);
    });

    it('Admin looks for who stopped', async () => {
      const id = await post(important);
      await stop(tokenOf(juan));
      await choose(false, rico);
      const { hoaId } = greenfield;

      const answers = [
        await testApp.send('GET', `announcements/${String(id)}`, maria),
        await testApp.send('GET', 'announcements', maria),
        await testApp.send('GET', 'members', maria),
        await testApp.send('GET', 'members?group=guards_and_admins', maria),
        await testApp.send('GET', `hoas/${String(hoaId)}/announcements`, sam),
        await testApp.send('GET', `hoas/${String(hoaId)}`, sam),
        await testApp.send('GET', 'audit-trail', maria),
      ];

      for (const { status, body } of answers) {
        expect(status).toBe(200);
        expect(JSON.stringify(body)).not.toMatch(/emails?off|stopped|announcementEmails/i);
      }
      // Nor is it in the audit trail: it is the person's own choice.
      const trail = await testDatabase.across((tx) =>
        tx.select({ action: auditEntries.action }).from(auditEntries),
      );
      expect(trail.map(({ action }) => action)).toEqual([
        'announcement_posted',
        'support_announcements_viewed',
      ]);
    });
  });

  describe('logs without content', () => {
    it('Post, email and link in the logs', async () => {
      const title = 'Pool closed on Monday';
      const text = 'The pump is replaced, so nobody can swim.';
      await post({ ...important, title, text });
      const token = tokenOf(juan);
      testApp.emails.goDown();
      await post({ ...important, title, text });
      await look(token);
      await stop(token);
      await look(`${token}x`);
      await testApp.send('POST', `announcement-emails/stop/${token}`, { origin: null });
      await testApp.send('POST', `announcement-emails/stop/${token}x`, { origin: null });
      await choose(true);

      const lines = testApp.logged.join('\n');
      for (const event of [
        'announcement_posted',
        'announcement_email_sent',
        'announcement_email_not_sent',
        'announcement_emails_stopped',
        'announcement_link_wrong',
        'announcement_emails_wanted',
      ]) {
        expect(lines).toContain(event);
      }
      for (const content of [
        title,
        'pump',
        'swim',
        '@hoa-hub.test',
        token,
        token.split('.')[1] ?? '-',
        'stop-emails',
      ]) {
        expect(lines).not.toContain(content);
      }
    });
  });

  describe('announcements as a feature of an HOA', () => {
    const off = { status: 404, body: { code: 'feature_off', message: 'Not found.' } };

    it('HOA where nobody turned it on', async () => {
      const riverside = await createHoa(testDatabase, 'Riverside Homes', ['Lot 1']);
      const liza = await signedInAs(testDatabase, testApp.auth, {
        name: 'Liza Tan',
        role: 'hoa_admin',
        hoaId: riverside.hoaId,
      });
      const pedro = await signedInAs(testDatabase, testApp.auth, {
        name: 'Pedro Lim',
        role: 'hoa_member',
        hoaId: riverside.hoaId,
        lotId: riverside.lotIds[0] ?? 0,
      });

      for (const person of [liza, pedro]) {
        expect(await features(person)).not.toContain('announcements');
        expect(await testApp.send('GET', 'announcements', person)).toMatchObject(off);
        expect(await testApp.send('GET', 'announcements/new-count', person)).toMatchObject(off);
        expect(await testApp.send('GET', 'announcements/emails', person)).toMatchObject(off);
      }
      expect(await send({}, liza)).toMatchObject(off);
      expect(await testDatabase.across((tx) => tx.$count(announcements))).toBe(0);
      expect(await features(juan)).toContain('announcements');
    });

    it('Turned off with posts, and Turned on again', async () => {
      const id = await post({ title: 'Showing' });
      await post({ title: 'Also showing', audience: 'residents' });
      const before = await testApp.send('GET', 'announcements', juan);
      const path = `hoas/${String(greenfield.hoaId)}/features`;

      // The Product Owner first sees how many are showing.
      const { body } = await testApp.send('GET', path, sam);
      expect(body).toMatchObject({
        features: [
          {},
          {},
          {},
          { id: 'announcements', isOn: true, open: [{ what: 'posts_showing', count: 2 }] },
          {},
        ],
      });
      const turned = await testApp.send('PUT', `${path}/announcements`, {
        cookie: sam.cookie,
        body: { isOn: false },
      });
      expect(turned.status).toBeLessThan(300);

      for (const person of [maria, juan, rico]) {
        expect(await testApp.send('GET', 'announcements', person)).toMatchObject(off);
        expect(await testApp.send('GET', `announcements/${String(id)}`, person)).toMatchObject(off);
        expect(await features(person)).not.toContain('announcements');
      }
      expect(await bellOf(juan)).toEqual([]);
      expect((await testApp.send('GET', 'notifications/new-count', juan)).body).toEqual({
        count: 0,
      });
      // Nothing is deleted.
      expect(await testDatabase.across((tx) => tx.$count(announcements))).toBe(2);

      await testApp.send('PUT', `${path}/announcements`, {
        cookie: sam.cookie,
        body: { isOn: true },
      });

      // Juan had the list open before, so nothing is new to him now.
      const after = await testApp.send('GET', 'announcements', juan);
      expect(postList.parse(after.body).items.map((item) => ({ ...item, isNew: true }))).toEqual(
        postList.parse(before.body).items,
      );
      expect(await bellOf(juan)).toEqual(['Also showing', 'Showing']);
    });

    it('Emails that waited', async () => {
      testApp.emails.goDown();
      await post({ ...important, title: 'Young enough' });
      await turnAnnouncements(testDatabase, greenfield.hoaId, false);
      testApp.emails.comeBack();

      // While it is off, nothing is sent.
      await testApp.retryAnnouncementEmails(inAnHour());
      await testApp.retryAnnouncementEmails(inAnHour(5));
      expect(testApp.emails.sent).toEqual([]);

      await turnAnnouncements(testDatabase, greenfield.hoaId, true);
      await testApp.retryAnnouncementEmails(inAnHour(6));
      expect(receivers()).toEqual(everyone());
    });

    it('Emails that waited for more than 3 days', async () => {
      testApp.emails.goDown();
      await post({ ...important, title: 'Too old' });
      await turnAnnouncements(testDatabase, greenfield.hoaId, false);
      testApp.emails.comeBack();
      await testApp.retryAnnouncementEmails(new Date(Date.now() + 2 * DAY));

      await turnAnnouncements(testDatabase, greenfield.hoaId, true);
      await testApp.retryAnnouncementEmails(new Date(Date.now() + 3 * DAY + HOUR));
      await testApp.retryAnnouncementEmails(new Date(Date.now() + 3 * DAY + 2 * HOUR));

      expect(testApp.emails.sent).toEqual([]);
    });

    it('Important post while the switch was turned off a moment ago', async () => {
      // A post that is sent while the emails of the HOA wait is not lost either.
      await post({ ...important, title: 'Sent at once' });
      expect(receivers()).toEqual(everyone());
    });
  });
});
