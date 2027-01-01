import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createAccount, signInCookie, TEST_PASSWORD } from '../../test/accounts.js';
import type { Person } from '../../test/announcements.js';
import { newDevice, savedDevices, turnOn } from '../../test/devices.js';
import { turnFeature } from '../../test/features.js';
import { createHoa, requestedBy, signedInAs, type TestHoa } from '../../test/hoas.js';
import { startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { estates, memberships } from '../auth/auth.schema.js';
import { runInHoa } from '../auth/hoa-scope.js';
import { notifications } from '../notifications/notifications.schema.js';
import { pushChoices, pushDevices, pushSends } from './push.schema.js';

const testDatabase = openTestDatabase();
const PASSWORD = 'a-new-long-password';
const ago = (hours: number) => new Date(Date.now() - hours * 60 * 60 * 1000);

/** Whose devices are on, and what each person chose: tasks 1.1 to 1.3, 1.7 and 1.9 of add-phone-notifications. */
describe('the devices and choices of a person', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let riverside: TestHoa;
  let maria: Person;
  let juan: Person;
  let ana: Person;
  let rico: Person;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    testApp.pushes.reset();
    testApp.emails.sent.length = 0;
    testApp.logged.length = 0;
    greenfield = await createHoa(testDatabase, 'Greenfield Village', ['Lot 14']);
    riverside = await createHoa(testDatabase, 'Riverside Homes', ['Lot 1']);
    const { hoaId } = greenfield;
    const [lotId = 0] = greenfield.lotIds;
    await turnFeature(testDatabase, hoaId, 'phone_notifications', true);
    await turnFeature(testDatabase, hoaId, 'announcements', true);
    const as = (person: Parameters<typeof signedInAs>[2]): Promise<Person> =>
      signedInAs(testDatabase, testApp.auth, person);
    maria = await as({ name: 'Maria Lim', role: 'hoa_admin', hoaId });
    juan = await as({ name: 'Juan Cruz', role: 'hoa_member', hoaId, lotId });
    ana = await as({ name: 'Ana Reyes', role: 'hoa_member', hoaId, lotId });
    rico = await as({ name: 'Rico Santos', role: 'security', hoaId });
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  const stateOf = async ({ cookie }: Person, address?: string) =>
    (
      await testApp.send('POST', 'push/state', {
        cookie,
        body: address === undefined ? {} : { address },
      })
    ).body;
  const groupsOf = async (person: Person) =>
    z
      .object({ groups: z.array(z.object({ group: z.string(), isOn: z.boolean() })) })
      .parse(await stateOf(person)).groups;
  const on = async (person: Person, device = newDevice()) => {
    expect((await turnOn(testApp, person, device)).status).toBe(204);
    return device.address;
  };
  const turnGroup = ({ cookie }: Person, group: string, isOn: boolean) =>
    testApp.send('PUT', `push/groups/${group}`, { cookie, body: { isOn } });

  describe('turning notifications on for a device', () => {
    it('Member turns it on', async () => {
      const address = await on(juan);
      expect(await savedDevices(testDatabase)).toEqual([{ accountId: juan.accountId, address }]);
      expect(testApp.pushes.taken).toEqual([
        {
          address,
          message: {
            title: 'Greenfield Village',
            body: 'Notifications are on for this device.',
            path: '/account',
            tag: 'notifications-on',
            keepSeconds: 3600,
            isUrgent: false,
          },
        },
      ]);
      expect(await stateOf(juan, address)).toMatchObject({ isThisOn: true, devices: 1 });
    });

    it('sends no first notification to a device that turns itself on again', async () => {
      const device = newDevice();
      expect((await turnOn(testApp, juan, device, true)).status).toBe(204);
      expect(await savedDevices(testDatabase)).toHaveLength(1);
      expect(testApp.pushes.tries).toEqual([]);
    });

    it('Turned off on the Account page', async () => {
      const address = await on(juan);
      const other = await on(juan);
      const off = await testApp.send('POST', 'push/device/off', {
        cookie: juan.cookie,
        body: { address },
      });
      expect(off.status).toBe(204);
      expect(await savedDevices(testDatabase)).toEqual([
        { accountId: juan.accountId, address: other },
      ]);
      expect(await stateOf(juan, address)).toMatchObject({ isThisOn: false, devices: 1 });
    });

    it('Same device twice', async () => {
      const device = newDevice();
      await on(juan, device);
      const newKeys = { ...newDevice(), address: device.address };
      await on(juan, newKeys);
      const saved = await testDatabase.db.select().from(pushDevices);
      expect(saved).toHaveLength(1);
      // The browser may give new keys for the same address.
      expect(saved[0]).toMatchObject({ p256dh: newKeys.p256dh, auth: newKeys.auth });
      expect(testApp.pushes.taken).toHaveLength(1);
    });

    it('Sixth device', async () => {
      const addresses: string[] = [];
      for (let count = 0; count < 5; count += 1) {
        addresses.push(await on(juan));
      }
      // The first was used just now, so the second is the one that was not used for the longest.
      const [first = '', second = ''] = addresses;
      const usedAt = (address: string, at: Date) =>
        testDatabase.db
          .update(pushDevices)
          .set({ lastUsedAt: at })
          .where(eq(pushDevices.address, address));
      await usedAt(second, ago(5));
      await usedAt(first, ago(1));
      const sixth = await on(juan);

      const left = (await savedDevices(testDatabase)).map(({ address }) => address);
      expect(left).toEqual([first, ...addresses.slice(2), sixth]);
      expect(await stateOf(juan, sixth)).toMatchObject({ isThisOn: true, devices: 5 });
    });

    it('Shared phone', async () => {
      const device = newDevice();
      await on(juan, device);
      await on(ana, device);
      expect(await savedDevices(testDatabase)).toEqual([
        { accountId: ana.accountId, address: device.address },
      ]);
      expect(await stateOf(juan, device.address)).toMatchObject({ isThisOn: false, devices: 0 });
    });

    it("Someone else's devices", async () => {
      const address = await on(juan);
      const sam = await createAccount(testApp.auth, testDatabase.db, 'Sam Navarro', {
        productOwner: true,
      });
      const owner = { cookie: await signInCookie(testApp.auth, sam.email) };
      for (const { cookie } of [maria, ana, owner]) {
        for (const path of [
          'push/devices',
          'push/state',
          `push/devices/${String(juan.accountId)}`,
        ]) {
          expect((await testApp.send('GET', path, { cookie })).status).toBe(404);
        }
      }
      // A neighbor who knows the address learns nothing about it and cannot turn it off.
      expect(await stateOf(ana, address)).toMatchObject({ isThisOn: false, devices: 0 });
      await testApp.send('POST', 'push/device/off', { cookie: ana.cookie, body: { address } });
      await testApp.send('DELETE', 'push/devices', { cookie: maria.cookie });
      expect(await savedDevices(testDatabase)).toEqual([{ accountId: juan.accountId, address }]);
    });

    it('Not in an HOA', async () => {
      const [estate] = await testDatabase.across((tx) =>
        tx.insert(estates).values({ name: 'Greenwoods Estate' }).returning({ id: estates.id }),
      );
      const estateId = estate?.id ?? 0;
      const as = (name: string, role: 'estate_admin' | 'security') =>
        signedInAs(testDatabase, testApp.auth, { name, role, estateId });
      const sam = await createAccount(testApp.auth, testDatabase.db, 'Sam Navarro', {
        productOwner: true,
      });
      const waiting = await requestedBy(testDatabase, testApp.auth, {
        name: 'Ben Torres',
        hoaId: greenfield.hoaId,
        lotId: greenfield.lotIds[0] ?? 0,
      });
      const people = [
        await as('Elena Diaz', 'estate_admin'),
        await as('Nilo Garcia', 'security'),
        { cookie: await signInCookie(testApp.auth, sam.email) },
        { cookie: await signInCookie(testApp.auth, waiting.email) },
      ];
      for (const person of people) {
        // Not their role, or no HOA that has it on.
        expect([403, 404]).toContain((await turnOn(testApp, person, newDevice())).status);
      }
      expect(await savedDevices(testDatabase)).toEqual([]);
    });

    it('Not signed in', async () => {
      expect((await turnOn(testApp, { cookie: '' }, newDevice())).status).toBe(401);
      expect(await savedDevices(testDatabase)).toEqual([]);
    });
  });

  describe('the address of a device', () => {
    it.each([
      'https://fcm.googleapis.com/fcm/send/abc:def',
      'https://web.push.apple.com/QGuQyavXutnMH',
      'https://updates.push.services.mozilla.com/wpush/v2/gAAAA',
      'https://db5p.notify.windows.com/w/?token=BQYAAAB',
    ])('Known carrying service: %s', async (address) => {
      await on(juan, newDevice(address));
      expect(await savedDevices(testDatabase)).toEqual([{ accountId: juan.accountId, address }]);
    });

    it.each([
      ['Address of someone’s choice, another host', 'https://example.com/push'],
      ['Address of someone’s choice, an inside address', 'https://169.254.169.254/latest'],
      ['Address of someone’s choice, this machine', 'https://localhost/api'],
      ['Address of someone’s choice, without https', 'http://fcm.googleapis.com/fcm/send/a'],
      ['Look-alike host, in front', 'https://push.apple.com.example.net/a'],
      ['Look-alike host, without the dot', 'https://notpush.apple.com/a'],
      ['Look-alike host, in the path', 'https://example.net/fcm.googleapis.com/fcm/send/a'],
      ['Name, password or port in the address', 'https://fcm.googleapis.com@example.net/a'],
      ['a name for a known host', 'https://someone:secret@fcm.googleapis.com/a'],
      ['another port', 'https://fcm.googleapis.com:8443/a'],
      ['Wrong shape, no address', 'fcm.googleapis.com'],
      ['Wrong shape, empty', ''],
      ['Wrong shape, too long', `https://fcm.googleapis.com/${'a'.repeat(2000)}`],
    ])('%s', async (_name, address) => {
      const answer = await turnOn(testApp, juan, newDevice(address));
      expect(answer.status).toBe(400);
      expect(await savedDevices(testDatabase)).toEqual([]);
      expect(testApp.pushes.tries).toEqual([]);
    });

    it.each([
      ['a key that is missing', { p256dh: undefined }],
      ['a key that is too short', { auth: 'abc' }],
      ['a key that is too long', { p256dh: 'A'.repeat(200) }],
      ['a key with other signs', { auth: '!!!!!!!!!!!!!!!!!!!!!!' }],
      ['the id of someone else', { accountId: 1 }],
    ])('Wrong shape: %s', async (_name, more) => {
      const body = { ...newDevice(), again: false, ...more };
      const answer = await testApp.send('PUT', 'push/device', { cookie: juan.cookie, body });
      expect(answer.status).toBe(400);
      expect(await savedDevices(testDatabase)).toEqual([]);
    });
  });

  describe('the groups', () => {
    it('are on until the person turns one off, for that person only', async () => {
      expect(await groupsOf(juan)).toEqual([
        { group: 'visitors', isOn: true },
        { group: 'payments', isOn: true },
        { group: 'announcements', isOn: true },
      ]);
      // Twice, as a slow phone may send it.
      expect((await turnGroup(juan, 'visitors', false)).status).toBe(204);
      expect((await turnGroup(juan, 'visitors', false)).status).toBe(204);
      expect(await groupsOf(juan)).toMatchObject([{ isOn: false }, { isOn: true }, { isOn: true }]);
      expect(await groupsOf(ana)).toMatchObject([{ isOn: true }, { isOn: true }, { isOn: true }]);
      expect((await turnGroup(juan, 'visitors', true)).status).toBe(204);
      expect(await groupsOf(juan)).toMatchObject([{ isOn: true }, { isOn: true }, { isOn: true }]);
    });

    it('Groups of a guard', async () => {
      expect(await groupsOf(rico)).toEqual([{ group: 'announcements', isOn: true }]);
      expect((await turnGroup(rico, 'payments', false)).status).toBe(403);
      // An admin is told about passes and posts, and never about their own payments.
      expect((await groupsOf(maria)).map(({ group }) => group)).toEqual([
        'visitors',
        'announcements',
      ]);
    });

    it('Feature that is off', async () => {
      await turnFeature(testDatabase, greenfield.hoaId, 'gate_passes', false);
      expect((await groupsOf(juan)).map(({ group }) => group)).toEqual([
        'payments',
        'announcements',
      ]);
      expect((await turnGroup(juan, 'visitors', false)).status).toBe(403);
    });

    it('Choice of another person', async () => {
      const answer = await testApp.send('PUT', 'push/groups/visitors', {
        cookie: ana.cookie,
        body: { isOn: false, accountId: juan.accountId },
      });
      expect(answer.status).toBe(400);
      expect(await testDatabase.across((tx) => tx.select().from(pushChoices))).toEqual([]);
      expect((await turnGroup(ana, 'everything', false)).status).toBe(400);
    });

    it('a choice or a try of one HOA cannot be read or written under another', async () => {
      await turnGroup(juan, 'visitors', false);
      const address = await on(juan);
      const [device] = await testDatabase.db
        .select({ id: pushDevices.id })
        .from(pushDevices)
        .where(eq(pushDevices.address, address));
      const [membership] = await testDatabase.across((tx) =>
        tx
          .select({ id: memberships.id })
          .from(memberships)
          .where(eq(memberships.accountId, juan.accountId)),
      );
      const { hoaId } = greenfield;
      const send = await testDatabase.across(async (tx) => {
        const [news] = await tx
          .insert(notifications)
          .values({ hoaId, accountId: juan.accountId, news: { kind: 'pages_changed' } })
          .returning({ id: notifications.id });
        const row = { hoaId, notificationId: news?.id ?? 0, deviceId: device?.id ?? 0 };
        await tx.insert(pushSends).values({ ...row, startedAt: new Date() });
        return row;
      });

      const other = <T>(work: Parameters<typeof runInHoa<T>>[2]) =>
        runInHoa(testDatabase.db, riverside.hoaId, work);
      expect(await other(({ tx }) => tx.select().from(pushChoices))).toEqual([]);
      expect(await other(({ tx }) => tx.select().from(pushSends))).toEqual([]);
      await expect(
        other(({ tx }) =>
          tx
            .insert(pushChoices)
            .values({ hoaId, membershipId: membership?.id ?? 0, groupOff: 'payments' }),
        ),
      ).rejects.toMatchObject({ cause: { code: '42501' } });
      await expect(
        other(({ tx }) => tx.insert(pushSends).values({ ...send, startedAt: new Date() })),
      ).rejects.toMatchObject({ cause: { code: '42501' } });
    });
  });

  describe('when a device is taken off the list', () => {
    it('Signed out', async () => {
      const address = await on(juan);
      const other = await on(juan);
      const { cookie } = juan;
      // What the app does when Sign out is pressed (Decision 10).
      await testApp.send('POST', 'push/device/off', { cookie, body: { address } });
      await testApp.send('POST', 'auth/sign-out', { cookie });
      expect(await savedDevices(testDatabase)).toEqual([
        { accountId: juan.accountId, address: other },
      ]);
    });

    it('Password changed', async () => {
      const here = await on(juan);
      await on(juan);
      const anas = await on(ana);
      const change = (body: object) =>
        testApp.send('POST', 'auth/password/change', { cookie: juan.cookie, body });
      const wrong = await change({
        currentPassword: 'not-the-password',
        newPassword: PASSWORD,
        deviceAddress: here,
      });
      expect(wrong.status).toBeGreaterThanOrEqual(400);
      expect(await savedDevices(testDatabase)).toHaveLength(3);

      const right = await change({
        currentPassword: TEST_PASSWORD,
        newPassword: PASSWORD,
        deviceAddress: here,
      });
      expect(right.status).toBe(204);
      expect(await savedDevices(testDatabase)).toEqual([
        { accountId: juan.accountId, address: here },
        { accountId: ana.accountId, address: anas },
      ]);
    });

    it('Password changed, by a browser without notifications', async () => {
      await on(juan);
      await testApp.send('POST', 'auth/password/change', {
        cookie: juan.cookie,
        body: { currentPassword: TEST_PASSWORD, newPassword: PASSWORD },
      });
      expect(await savedDevices(testDatabase)).toEqual([]);
    });

    it('Password changed, by a reset link', async () => {
      await on(juan);
      const anas = await on(ana);
      await testApp.send('POST', 'auth/password-reset/request', { body: { email: juan.email } });
      await expect.poll(() => testApp.emails.sentTo(juan.email)).toHaveLength(1);
      const token = /#(?:token=)?([\w.-]+)/.exec(testApp.emails.sentTo(juan.email)[0]?.text ?? '');
      const reset = await testApp.send('POST', 'auth/password-reset', {
        body: { token: token?.[1], password: PASSWORD },
      });
      expect(reset.status).toBeLessThan(300);
      expect(await savedDevices(testDatabase)).toEqual([
        { accountId: ana.accountId, address: anas },
      ]);
    });

    it('Removed member', async () => {
      await on(juan);
      const anas = await on(ana);
      const [member] = await testDatabase.across((tx) =>
        tx
          .select({ id: memberships.id })
          .from(memberships)
          .where(eq(memberships.accountId, juan.accountId)),
      );
      const removed = await testApp.send('POST', `members/${String(member?.id)}/remove`, {
        cookie: maria.cookie,
      });
      expect(removed.status).toBeLessThan(300);
      expect(await savedDevices(testDatabase)).toEqual([
        { accountId: ana.accountId, address: anas },
      ]);
    });

    it('Turn off everywhere', async () => {
      await on(juan);
      await on(juan);
      const anas = await on(ana);
      const off = await testApp.send('DELETE', 'push/devices', { cookie: juan.cookie });
      expect(off.status).toBe(204);
      expect(await savedDevices(testDatabase)).toEqual([
        { accountId: ana.accountId, address: anas },
      ]);
      expect(await stateOf(juan)).toMatchObject({ isThisOn: false, devices: 0 });
    });
  });

  it('HOA where nobody turned it on', async () => {
    const liza = await signedInAs(testDatabase, testApp.auth, {
      name: 'Liza Tan',
      role: 'hoa_admin',
      hoaId: riverside.hoaId,
    });
    expect(await turnOn(testApp, liza, newDevice())).toMatchObject({
      status: 404,
      body: { code: 'feature_off' },
    });
    expect(await savedDevices(testDatabase)).toEqual([]);
  });
});
