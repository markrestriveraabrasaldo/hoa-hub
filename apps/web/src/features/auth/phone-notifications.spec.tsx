import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { fakePhone, iPhoneSafari, otherBrowser, SERVER_KEY } from '../../test/fake-phone.ts';
import {
  answer,
  done,
  notSignedIn,
  openApp,
  PEDRO_ACCOUNT,
  refused,
  signedIn,
  signedInAsAdmin,
  signedInAsGuard,
  signedInAsProductOwner,
  signedInToEstate,
  signedInWithRole,
  stubBackend,
} from '../../test/open-app.tsx';

const STATE = 'POST push/state';
const TURN_ON = 'PUT push/device';
const TURN_OFF = 'POST push/device/off';
const SIGN_OUT = 'POST auth/sign-out';
const ALL = ['visitors', 'payments', 'announcements'];
const FIRST_ADDRESS = 'https://fcm.googleapis.com/fcm/send/device-1';

/** What the server says about the person and this device. */
function state({
  isThisOn = false,
  devices = Number(isThisOn),
  groups = ALL,
  off = [] as readonly string[],
  key = SERVER_KEY,
} = {}) {
  return answer({
    key,
    isThisOn,
    devices,
    groups: groups.map((group) => ({ group, isOn: !off.includes(group) })),
  });
}
const button = (name: string) => screen.getByRole('button', { name });
const card = () => screen.queryByRole('heading', { name: /^Notifications on this/ });
const part = async () =>
  within(
    (await screen.findByRole('heading', { name: 'Notifications' })).closest('section') ??
      document.body,
  );

/** The app as it opens after sign-in. */
const openFirst = (me = signedIn, reply = state()) => {
  const backend = stubBackend({ 'GET auth/me': me, [STATE]: reply, [TURN_ON]: done });
  return { ...openApp('/'), ...backend };
};

const start = (onWithKey: string, isThisOn: boolean) => {
  const phone = fakePhone({ permission: 'granted', onWithKey });
  const { sent } = stubBackend({
    'GET auth/me': signedIn,
    [STATE]: state({ isThisOn }),
    [TURN_ON]: done,
  });
  openApp('/');
  return { phone, sent };
};

const openAccount = (reply = state({ isThisOn: true, devices: 2 }), me = signedIn) => {
  const backend = stubBackend({
    'GET auth/me': me,
    'GET auth/account': answer(PEDRO_ACCOUNT),
    [STATE]: reply,
    [TURN_ON]: done,
    [TURN_OFF]: done,
    'DELETE push/devices': done,
    'PUT push/groups/payments': done,
    [SIGN_OUT]: done,
  });
  return { ...openApp('/account'), ...backend };
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

/** Task 2.2 of add-phone-notifications. */
describe('the card that offers notifications', () => {
  it('Card after sign-in: is on the first page, and asks the phone only after a press', async () => {
    const phone = fakePhone();
    const { user, sent, replies, address } = openFirst();
    expect(
      await screen.findByText(/Know right away when your visitor is at the gate/),
    ).toBeVisible();
    expect(
      screen.getByText('A locked screen shows what happened, never a name or an amount.'),
    ).toBeVisible();
    expect(address()).toBe('/bills');
    expect(phone.asked).toBe(0);
    expect(sent[STATE]?.[0]).toEqual({});

    replies[STATE] = state({ isThisOn: true });
    await user.click(button('Turn on notifications'));

    expect(
      await screen.findByText(
        /Notifications are on for this phone. You can change this on your Account page./,
      ),
    ).toBeVisible();
    expect(phone.asked).toBe(1);
    expect(phone.subscribedWith).toEqual([SERVER_KEY]);
    expect(sent[TURN_ON]).toEqual([
      { address: FIRST_ADDRESS, p256dh: 'the-public-key', auth: 'the-auth', again: false },
    ]);
    await waitFor(() => {
      expect(card()).not.toBeInTheDocument();
    });
  });

  it('Not now: is gone, and does not come back on this device', async () => {
    fakePhone();
    const first = openFirst();
    await screen.findByText(/Know right away/);
    await first.user.click(button('Not now'));
    expect(card()).not.toBeInTheDocument();
    first.close();

    const second = openFirst();
    await waitFor(() => {
      expect(second.sent[STATE]).toBeDefined();
    });
    expect(await screen.findByRole('heading', { name: 'Bills' })).toBeVisible();
    expect(card()).not.toBeInTheDocument();
  });

  it('iPhone in Safari: says how to add the app to the Home Screen, with no button that cannot work', async () => {
    otherBrowser(iPhoneSafari('18.6'));
    openFirst();
    expect(
      await screen.findByText(
        'On an iPhone, notifications work once this app is on your Home Screen.',
      ),
    ).toBeVisible();
    expect(screen.getByText('Add to Home Screen')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Turn on notifications' })).toBeNull();
    expect(button('Not now')).toBeVisible();
  });

  it('Phone says no: the card is gone for good', async () => {
    const phone = fakePhone();
    phone.answer = 'denied';
    const { user, sent } = openFirst();
    await screen.findByText(/Know right away/);
    await user.click(button('Turn on notifications'));
    await waitFor(() => {
      expect(card()).not.toBeInTheDocument();
    });
    expect(sent[TURN_ON]).toBeUndefined();
    expect(phone.subscribedWith).toEqual([]);
  });

  it('says so when the phone could not do it, and can be pressed again', async () => {
    const phone = fakePhone();
    phone.worksOnline = false;
    const { user, sent } = openFirst();
    await screen.findByText(/Know right away/);
    await user.click(button('Turn on notifications'));
    expect(await screen.findByText(/This phone could not turn notifications on/)).toBeVisible();
    expect(sent[TURN_ON]).toBeUndefined();

    phone.worksOnline = true;
    await user.click(button('Turn on notifications'));
    expect(await screen.findByText(/Notifications are on for this phone/)).toBeVisible();
    expect(card()).not.toBeInTheDocument();
  });

  it.each([
    ['an iPhone older than iOS 16.4', iPhoneSafari('16.3')],
    ['another browser', 'Mozilla/5.0 (X11; Linux x86_64) Old/1.0'],
  ])(
    'Cannot show notifications: %s gets no card, and the server is not asked',
    async (_, agent) => {
      otherBrowser(agent);
      const { sent } = openFirst();
      expect(await screen.findByRole('heading', { name: 'Bills' })).toBeVisible();
      expect(card()).not.toBeInTheDocument();
      expect(sent[STATE]).toBeUndefined();
    },
  );

  it.each([
    ['a member', signedInWithRole('hoa_member', ['dues', 'gate_passes'])],
    ['a Product Owner', signedInAsProductOwner],
    ['an Estate Admin', signedInToEstate('estate_admin')],
    ['a guard of an estate', signedInToEstate('security')],
  ])(
    'HOA where nobody turned it on: %s gets no card, and the server is not asked',
    async (_, me) => {
      fakePhone();
      const { sent } = openFirst(me);
      await screen.findAllByRole('heading');
      expect(card()).not.toBeInTheDocument();
      expect(sent[STATE]).toBeUndefined();
    },
  );

  it.each([
    ['guard', signedInAsGuard, ['announcements'], 'Know right away when your HOA posts news.'],
    [
      'admin',
      signedInAsAdmin,
      ['visitors', 'announcements'],
      'Know right away when your visitor is at the gate or your HOA posts news.',
    ],
  ])('tells a %s about what they can get', async (_, me, groups, sentence) => {
    fakePhone();
    openFirst(me, state({ groups }));
    expect(await screen.findByText(sentence)).toBeVisible();
  });

  it('is on no other page', async () => {
    fakePhone();
    const { sent } = stubBackend({
      'GET auth/me': signedIn,
      [STATE]: state(),
      'GET auth/account': answer(PEDRO_ACCOUNT),
    });
    openApp('/account');
    expect(
      await screen.findByRole('switch', { name: 'Notifications on this phone' }),
    ).toBeVisible();
    expect(sent[STATE]).toBeDefined();
    expect(card()).not.toBeInTheDocument();
  });
});

/** Task 2.4. */
describe('a device whose key is not the server’s any more', () => {
  it('turns itself on again with the new key, without a question', async () => {
    const { phone, sent } = start('BOldKeyOfServer1', true);
    await waitFor(() => {
      expect(sent[TURN_ON]?.[0]).toMatchObject({ again: true });
    });
    expect(phone.subscribedWith[0]).toBe(SERVER_KEY);
    expect(phone.asked).toBe(0);
  });

  it.each([
    ['one with the right key', SERVER_KEY, true],
    ['one that was turned off from another phone', 'BOldKeyOfServer1', false],
  ])('leaves alone %s', async (_, key, isThisOn) => {
    const { phone, sent } = start(key, isThisOn);
    await screen.findByRole('heading', { name: 'Bills' });
    await waitFor(() => {
      expect(sent[STATE]).toBeDefined();
    });
    expect(sent[TURN_ON]).toBeUndefined();
    expect(phone.subscribedWith).toEqual([]);
  });
});

/** Task 2.3. */
describe('notifications on the account page', () => {
  const on = { permission: 'granted', onWithKey: SERVER_KEY } as const;

  it('Turned off on the Account page: ends the address of the device, and tells the server', async () => {
    const phone = fakePhone(on);
    const { user, sent, replies } = openAccount();
    const shown = await part();
    expect(shown.getByText('Notifications are on')).toBeVisible();
    replies[STATE] = state({ devices: 1 });
    await user.click(shown.getByRole('switch', { name: 'Notifications on this phone' }));
    expect(await screen.findByText('Notifications are off')).toBeVisible();
    expect(sent[TURN_OFF]).toEqual([{ address: FIRST_ADDRESS }]);
    expect(phone.address).toBeNull();
  });

  it('turns it on again there', async () => {
    fakePhone({ permission: 'granted' });
    const { user, sent, replies } = openAccount(state());
    const shown = await part();
    expect(shown.queryByText('Turn off everywhere')).toBeNull();
    replies[STATE] = state({ isThisOn: true });
    await user.click(shown.getByRole('switch', { name: 'Notifications on this phone' }));
    expect(await screen.findByText('Notifications are on')).toBeVisible();
    expect(sent[TURN_ON]).toHaveLength(1);
  });

  it('has a switch for each group, and says that one is off on all devices', async () => {
    fakePhone(on);
    const { user, sent, replies } = openAccount();
    const shown = await part();
    for (const line of [
      'A visitor at the gate, a pass approved',
      'A payment decided, an overdue bill',
      'New posts of your HOA',
    ]) {
      expect(shown.getByText(line)).toBeVisible();
    }
    replies[STATE] = state({ isThisOn: true, off: ['payments'] });
    await user.click(shown.getByRole('switch', { name: 'Payments and bills' }));
    expect(await screen.findByText('Off on all your devices')).toBeVisible();
    expect(sent['PUT push/groups/payments']).toEqual([{ isOn: false }]);
  });

  it('Turn off everywhere: asks first, and then turns every device off', async () => {
    const phone = fakePhone(on);
    const { user, sent, replies } = openAccount();
    const shown = await part();
    expect(shown.getByText('On for 2 of your devices')).toBeVisible();
    await user.click(shown.getByRole('button', { name: 'Turn off everywhere' }));
    expect(screen.getByText('Turn off notifications on all your devices?')).toBeVisible();
    expect(sent['DELETE push/devices']).toBeUndefined();
    replies[STATE] = state();
    await user.click(button('Turn off'));
    await waitFor(() => {
      expect(screen.queryByText('Turn off everywhere')).toBeNull();
    });
    expect(sent['DELETE push/devices']).toHaveLength(1);
    expect(phone.address).toBeNull();
  });

  it('Groups of a guard: has the switch for Announcements only', async () => {
    fakePhone(on);
    openAccount(state({ isThisOn: true, groups: ['announcements'] }), signedInAsGuard);
    const shown = await part();
    expect(shown.getAllByRole('switch').map((one) => one.getAttribute('aria-label'))).toEqual([
      'Notifications on this phone',
      'Announcements',
    ]);
  });

  it('Feature that is off: has no switch for a group the server leaves out', async () => {
    fakePhone(on);
    openAccount(state({ isThisOn: true, groups: ['payments', 'announcements'] }));
    const shown = await part();
    expect(shown.getByText('Payments and bills')).toBeVisible();
    expect(shown.queryByText('Visitors and passes')).toBeNull();
  });

  it('Phone says no: says that they are blocked and how to allow them, with no switch', async () => {
    fakePhone({ permission: 'denied' });
    openAccount(state());
    const shown = await part();
    expect(shown.getByText('Blocked in the settings of this phone')).toBeVisible();
    expect(shown.getByText(/This phone does not allow notifications from this app/)).toBeVisible();
    expect(shown.queryByRole('switch', { name: 'Notifications on this phone' })).toBeNull();
  });

  it('has the two steps for an iPhone in Safari', async () => {
    otherBrowser(iPhoneSafari('18.6'));
    openAccount(state());
    const shown = await part();
    expect(shown.getByText('Add to Home Screen')).toBeVisible();
    expect(shown.queryByRole('switch', { name: 'Notifications on this phone' })).toBeNull();
  });

  it('says what the server refused, and shows what is true', async () => {
    fakePhone(on);
    const { user, replies } = openAccount();
    replies['PUT push/groups/payments'] = refused(400, 'not_valid', 'Check the form.');
    const shown = await part();
    await user.click(shown.getByRole('switch', { name: 'Payments and bills' }));
    expect(await shown.findByText('Check the form.')).toBeVisible();
    expect(shown.getByRole('switch', { name: 'Payments and bills' })).toBeChecked();
  });

  it.each([
    ['in an HOA where it is off', signedInWithRole('hoa_member', ['dues'])],
    ['for a Product Owner', signedInAsProductOwner],
  ])('HOA where nobody turned it on: has no part %s', async (_, me) => {
    fakePhone(on);
    const { sent } = openAccount(state(), me);
    await screen.findByText('How you sign in');
    expect(screen.queryByRole('heading', { name: 'Notifications' })).toBeNull();
    expect(sent[STATE]).toBeUndefined();
  });

  /** Task 1.9, the part of the app. */
  it('Signed out: ends the address of the device first, then signs out and says which it was', async () => {
    const phone = fakePhone(on);
    const { user, replies, sent, address } = openAccount();
    await part();
    replies[SIGN_OUT] = () => {
      phone.events.push(SIGN_OUT);
      return new Response(null, { status: 204 });
    };
    await user.click(button('Sign out'));
    await waitFor(() => {
      expect(address()).toBe('/sign-in');
    });
    expect(phone.events).toEqual(['address ended', SIGN_OUT]);
    // The server takes it off the list, whichever HOA is open.
    expect(sent[SIGN_OUT]).toEqual([{ deviceAddress: FIRST_ADDRESS }]);
  });

  it.each([
    [
      'the server cannot be reached',
      () => {
        throw new TypeError('Failed to fetch');
      },
    ],
    ['the session has ended', notSignedIn],
  ])('Signed out without a connection: the address is ended when %s', async (_, reply) => {
    const phone = fakePhone(on);
    const { user, replies, sent } = openAccount();
    await part();
    replies[SIGN_OUT] = reply;
    await user.click(button('Sign out'));
    await waitFor(() => {
      expect(sent[SIGN_OUT]).toHaveLength(1);
    });
    expect(phone.address).toBeNull();
  });

  it('Password changed: says which device this is, so that it stays on', async () => {
    fakePhone(on);
    const { user, sent, replies } = openAccount();
    replies['POST auth/password/change'] = done;
    await part();
    await user.click(button('Change your password'));
    await user.type(screen.getByLabelText('Current password'), 'old-password');
    await user.type(screen.getByLabelText('New password'), 'a-new-password');
    await user.click(button('Save new password'));
    expect(await screen.findByText('Your password is changed')).toBeVisible();
    expect(sent['POST auth/password/change']).toEqual([
      {
        currentPassword: 'old-password',
        newPassword: 'a-new-password',
        deviceAddress: FIRST_ADDRESS,
      },
    ]);
  });
});

/** Task 2.1a. */
describe('where a tap leads', () => {
  it('Signed out: goes to the sign-in page, and after it to the page of the notification', async () => {
    const { replies } = stubBackend({
      'GET auth/me': notSignedIn,
      'POST auth/sign-in': done,
      'GET announcements/5': refused(404, 'not_found', 'Not found.'),
    });
    const { user, address } = openApp('/announcements/5#from-notification');
    await user.type(await screen.findByLabelText('Email'), 'pedro.cruz@hoa-hub.test');
    await user.type(screen.getByLabelText('Password'), 'a-password');
    replies['GET auth/me'] = signedIn;
    await user.click(button('Sign in'));
    // Post is gone: the page says so.
    expect(await screen.findByText(/This isn’t here. It may have been removed/)).toBeVisible();
    expect(address()).toBe('/announcements/5');
  });

  it('goes to the first page after signing in from anywhere else', async () => {
    const { replies } = stubBackend({ 'GET auth/me': notSignedIn, 'POST auth/sign-in': done });
    const { user, address } = openApp('/announcements/5');
    await user.type(await screen.findByLabelText('Email'), 'pedro.cruz@hoa-hub.test');
    await user.type(screen.getByLabelText('Password'), 'a-password');
    replies['GET auth/me'] = signedIn;
    await user.click(button('Sign in'));
    await waitFor(() => {
      expect(address()).toBe('/bills');
    });
  });

  it('Post is gone: a signed-in member reads that it is not there any more', async () => {
    stubBackend({
      'GET auth/me': signedIn,
      'GET announcements/5': refused(404, 'not_found', 'Not found.'),
    });
    openApp('/announcements/5#from-notification');
    expect(await screen.findByText(/This isn’t here. It may have been removed/)).toBeVisible();
  });
});
