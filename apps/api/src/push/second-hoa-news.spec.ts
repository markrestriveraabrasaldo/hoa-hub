import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createAccount, signInCookie } from '../../test/accounts.js';
import { idOf, type Person, postFields } from '../../test/announcements.js';
import { newDevice, savedDevices, turnOn } from '../../test/devices.js';
import { turnFeature } from '../../test/features.js';
import { formOf } from '../../test/forms.js';
import { alsoIn, createHoa, signedInAs, type TestHoa } from '../../test/hoas.js';
import { startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { memberships } from '../auth/auth.schema.js';
import { notifications } from '../notifications/notifications.schema.js';
import { DEFAULT_SITE } from '../site/default-site.js';

const testDatabase = openTestDatabase();
/** The public pages with every detail filled in. */
const pagesCalled = (title: string) => ({
  ...DEFAULT_SITE,
  details: {
    name: 'Village Gate',
    runBy: 'Village Gate Software',
    supportEmail: 'help@example.com',
    officer: 'Ana Reyes',
    address: '1 Maple Street, Greenfield',
  },
  home: { ...DEFAULT_SITE.home, title },
});
const meSchema = z.object({
  places: z.array(z.object({ hoaName: z.string(), newThings: z.number().nullable() })),
});

const lotOf = ({ lotIds: [first = 0] }: TestHoa) => first;

/** Emails, the bell and phones of someone in two HOAs (second-hoa spec, "News of several HOAs"). */
describe('news of two HOAs', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let riverside: TestHoa;
  let maria: Person;
  let liza: Person;
  /** A resident in both. */
  let juan: Person;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    testApp.pushes.reset();
    testApp.emails.sent.length = 0;
    testApp.emails.comeBack();
    greenfield = await createHoa(testDatabase, 'Greenfield Village', ['Lot 14']);
    riverside = await createHoa(testDatabase, 'Riverside Homes', ['Lot 3']);
    for (const { hoaId } of [greenfield, riverside]) {
      await turnFeature(testDatabase, hoaId, 'phone_notifications', true);
      await turnFeature(testDatabase, hoaId, 'announcements', true);
    }
    maria = await as({ name: 'Maria Lim', role: 'hoa_admin', hoaId: greenfield.hoaId });
    liza = await as({ name: 'Liza Tan', role: 'hoa_admin', hoaId: riverside.hoaId });
    juan = await as({
      name: 'Juan Cruz',
      role: 'hoa_member',
      hoaId: greenfield.hoaId,
      lotId: lotOf(greenfield),
    });
    await alsoIn(testDatabase, juan.accountId, {
      hoaId: riverside.hoaId,
      role: 'hoa_member',
      lotId: lotOf(riverside),
    });
  });

  afterEach(async () => {
    await testApp.announcementEmailsTried();
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  const as = (person: Parameters<typeof signedInAs>[2]): Promise<Person> =>
    signedInAs(testDatabase, testApp.auth, person);
  const get = async (path: string, { cookie }: Person) =>
    (await testApp.send('GET', path, { cookie })).body;
  const open = ({ cookie }: Person, { hoaId }: TestHoa) =>
    testApp.send('PUT', 'auth/open-hoa', { cookie, body: { hoaId } });
  const on = async (person: Person, device = newDevice()) => {
    expect((await turnOn(testApp, person, device, true)).status).toBe(204);
    return device.address;
  };
  const inGreenfield = async () => {
    await open(juan, greenfield);
  };
  /** With more than one HOA, a change has to say which one it is for. */
  const change = (method: 'PUT' | 'POST', path: string, { hoaId }: TestHoa, body: object = {}) =>
    testApp.send(method, path, { cookie: juan.cookie, body, pageHoa: hoaId });
  const turnOnHere = async (device = newDevice()) => {
    const answer = await change('PUT', 'push/device', greenfield, { ...device, again: true });
    expect(answer.status).toBe(204);
    return device.address;
  };
  const shownOn = (address: string) =>
    testApp.pushes.taken
      .filter((sent) => sent.address === address)
      .map(({ message: { title, body, path } }) => ({ title, body, path }));
  const announce = async (admin: Person, title: string, important = 'false') => {
    const body = formOf(postFields({ title, important }));
    const made = await testApp.send('POST', 'announcements', { cookie: admin.cookie, body });
    await testApp.announcementEmailsTried();
    return idOf(made.body);
  };
  const removeFrom = async (admin: Person, { hoaId }: TestHoa) => {
    const rows = await testDatabase.across((tx) =>
      tx.select().from(memberships).where(eq(memberships.accountId, juan.accountId)),
    );
    const id = rows.find((row) => row.hoaId === hoaId)?.id;
    await testApp.send('POST', `members/${String(id)}/remove`, { cookie: admin.cookie });
  };

  it('One phone for both HOAs', async () => {
    await inGreenfield();
    const phone = await turnOnHere();
    const ana = await as({
      name: 'Ana Reyes',
      role: 'hoa_member',
      hoaId: greenfield.hoaId,
      lotId: lotOf(greenfield),
    });
    const phoneOfAna = await on(ana);

    const clean = await announce(maria, 'Clean-up day');
    const gate = await announce(liza, 'Gate repair');

    const ofGreenfield = {
      title: 'Greenfield Village',
      body: 'Clean-up day',
      path: `/announcements/${String(clean)}?hoa=${String(greenfield.hoaId)}`,
    };
    expect(shownOn(phone)).toEqual([
      ofGreenfield,
      {
        title: 'Riverside Homes',
        body: 'Gate repair',
        path: `/announcements/${String(gate)}?hoa=${String(riverside.hoaId)}`,
      },
    ]);
    expect(shownOn(phoneOfAna)).toEqual([ofGreenfield]);
  });

  it('New things in the other HOA', async () => {
    await inGreenfield();
    await announce(liza, 'Gate repair');
    await announce(liza, 'Water is back');
    await announce(maria, 'Clean-up day');

    expect(meSchema.parse(await get('auth/me', juan)).places).toEqual([
      // The bell on the page says what is new in the one that is open.
      { hoaName: 'Greenfield Village', newThings: null },
      { hoaName: 'Riverside Homes', newThings: 2 },
    ]);
    expect(await get('notifications/new-count', juan)).toMatchObject({ count: 1 });

    await open(juan, riverside);
    expect(await get('notifications/new-count', juan)).toMatchObject({ count: 2 });
  });

  it('counts nothing of a feature that is off in the other HOA', async () => {
    await inGreenfield();
    await announce(liza, 'Gate repair');
    await turnFeature(testDatabase, riverside.hoaId, 'announcements', false);

    expect(meSchema.parse(await get('auth/me', juan)).places[1]).toMatchObject({ newThings: 0 });
  });

  it('Choices', async () => {
    await inGreenfield();
    const phone = await turnOnHere();

    const off = await change('PUT', 'push/groups/announcements', greenfield, { isOn: false });
    expect(off.status).toBe(204);
    await change('PUT', 'announcements/emails', greenfield, { isOn: false });
    await announce(maria, 'Clean-up day', 'true');
    await announce(liza, 'Gate repair', 'true');

    expect(testApp.pushes.sentTo(phone)).toEqual(['Important: Gate repair']);
    const emails = testApp.emails.sentTo(juan.email);
    expect(emails).toHaveLength(1);
    expect(emails[0]?.subject).toContain('Riverside Homes');
    expect(emails[0]?.text).toMatch(
      new RegExp(String.raw`/announcements/\d+\?hoa=${String(riverside.hoaId)}`),
    );
  });

  it('Signing out', async () => {
    await inGreenfield();
    const phone = await turnOnHere();
    const computer = await turnOnHere();
    // From a tab that shows the other one, where phone notifications are off.
    await open(juan, riverside);
    await turnFeature(testDatabase, riverside.hoaId, 'phone_notifications', false);

    const answer = await change('POST', 'auth/sign-out', greenfield, { deviceAddress: phone });

    expect(answer.status).toBe(204);
    await expect(savedDevices(testDatabase)).resolves.toEqual([
      { accountId: juan.accountId, address: computer },
    ]);
    await announce(maria, 'Clean-up day');
    await announce(liza, 'Gate repair');
    expect(testApp.pushes.sentTo(phone)).toEqual([]);
  });

  it('signs out without touching the device of somebody else', async () => {
    const ofLiza = await on(liza);

    await change('POST', 'auth/sign-out', greenfield, { deviceAddress: ofLiza });

    await expect(savedDevices(testDatabase)).resolves.toHaveLength(1);
  });

  it('keeps the phone after one HOA removed the person, and not after the last one did', async () => {
    await inGreenfield();
    const phone = await turnOnHere();

    await removeFrom(maria, greenfield);
    await announce(maria, 'Clean-up day');
    await announce(liza, 'Gate repair');
    expect(testApp.pushes.sentTo(phone)).toEqual(['Gate repair']);

    await removeFrom(liza, riverside);
    await expect(savedDevices(testDatabase)).resolves.toEqual([]);
  });

  it('tells a phone once that the pages of the app changed, and each bell', async () => {
    const owner = await createAccount(testApp.auth, testDatabase.db, 'Sam Navarro', {
      productOwner: true,
    });
    const sam = { ...owner, cookie: await signInCookie(testApp.auth, owner.email) };
    await turnFeature(testDatabase, greenfield.hoaId, 'phone_notifications', false);
    await open(juan, riverside);
    const device = newDevice();
    await change('PUT', 'push/device', riverside, { ...device, again: true });

    const send = (method: 'PUT' | 'POST', path: string, body: object) =>
      testApp.send(method, path, { cookie: sam.cookie, body });
    // Nobody is told of the first version, because nothing changed for them.
    for (const title of ['Welcome', 'Welcome home']) {
      await send('PUT', 'site/draft', pagesCalled(title));
      const answer = await send('POST', 'site/publish', { tellEveryone: true });
      expect(answer.status).toBeLessThan(300);
    }
    await testApp.sendWaitingPushes(new Date());

    expect(testApp.pushes.sentTo(device.address)).toHaveLength(1);
    await expect(
      testDatabase.across((tx) =>
        tx.$count(notifications, eq(notifications.accountId, juan.accountId)),
      ),
    ).resolves.toBe(2);
  });
});
