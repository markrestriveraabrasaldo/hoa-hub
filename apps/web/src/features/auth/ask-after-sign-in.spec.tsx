import { screen, waitFor } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { watchForOffer } from '../../lib/home-screen.ts';
import { fakePhone, iPhoneSafari, otherBrowser, SERVER_KEY } from '../../test/fake-phone.ts';
import {
  answer,
  done,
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
const NOT_NOW = 'Not now';
const ASK_NOTIFICATIONS = 'Know right away';
const ASK_HOME_SCREEN = 'Put this app on your Home Screen';
const DAY_MS = 24 * 60 * 60 * 1000;
const iPhoneChrome = (ios: string) =>
  `Mozilla/5.0 (iPhone; CPU iPhone OS ${ios} like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0.0.0 Mobile/15E148 Safari/604.1`;
const IPAD =
  'Mozilla/5.0 (iPad; CPU OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';

/** What the server says about the person and this device. */
const state = (groups = ['visitors', 'payments', 'announcements'], isThisOn = false) =>
  answer({
    key: SERVER_KEY,
    isThisOn,
    devices: Number(isThisOn),
    groups: groups.map((group) => ({ group, isOn: true })),
  });
const button = (name: string) => screen.getByRole('button', { name });
const title = (name: string) => screen.queryByRole('heading', { name });
const findTitle = (name: string) => screen.findByRole('heading', { name });

/** The app as it opens after sign-in. */
const open = ({ me = signedIn, reply = state(), at = '/' } = {}) => {
  const backend = stubBackend({
    'GET auth/me': me,
    'GET auth/account': answer(PEDRO_ACCOUNT),
    [STATE]: reply,
    [TURN_ON]: done,
  });
  return { ...openApp(at), ...backend };
};
const expectNoQuestion = () => {
  expect(title(ASK_NOTIFICATIONS)).not.toBeInTheDocument();
  expect(title(ASK_HOME_SCREEN)).not.toBeInTheDocument();
};

/** What Chrome on Android does when the app can be added. */
function offerApp(outcome: 'accepted' | 'dismissed') {
  const prompt = vi.fn<() => Promise<void>>(() => Promise.resolve());
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
    prompt,
    userChoice: Promise.resolve({ outcome }),
  });
  window.dispatchEvent(event);
  return { prompt, event };
}

beforeAll(watchForOffer);
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  // Whatever a test before this one left.
  window.dispatchEvent(new Event('appinstalled'));
});

describe('the page that offers notifications', () => {
  it('Before the first page: asks the phone only after a press, and then opens the first page', async () => {
    const phone = fakePhone();
    const { user, sent, replies } = open();
    expect(await findTitle(ASK_NOTIFICATIONS)).toBeVisible();
    for (const line of [
      'This phone can tell you, also when the app is closed:',
      'Your visitor is at the gate',
      'A payment is approved',
      'Your HOA posts news',
      'A locked screen shows what happened, never a name or an amount.',
    ]) {
      expect(screen.getByText(line)).toBeVisible();
    }
    expect(title('Bills')).not.toBeInTheDocument();
    expect(phone.asked).toBe(0);
    expect(sent[STATE]?.[0]).toEqual({});

    replies[STATE] = state(undefined, true);
    await user.click(button('Turn on notifications'));
    expect(
      await screen.findByText(
        /Notifications are on for this phone. You can change this on your Account page./,
      ),
    ).toBeVisible();
    expect(await findTitle('Bills')).toBeVisible();
    expectNoQuestion();
    expect(phone.asked).toBe(1);
    expect(sent[TURN_ON]).toEqual([
      {
        address: 'https://fcm.googleapis.com/fcm/send/device-1',
        p256dh: 'the-public-key',
        auth: 'the-auth',
        again: false,
      },
    ]);
  });

  it('Not now: opens the first page, and does not come back on this device', async () => {
    fakePhone();
    const first = open();
    await findTitle(ASK_NOTIFICATIONS);
    await first.user.click(button(NOT_NOW));
    expect(await findTitle('Bills')).toBeVisible();
    first.close();

    const second = open();
    expect(await findTitle('Bills')).toBeVisible();
    await waitFor(() => {
      expect(second.sent[STATE]).toBeDefined();
    });
    expectNoQuestion();
  });

  it('Phone says no: opens the first page', async () => {
    const phone = fakePhone();
    phone.answer = 'denied';
    const { user, sent } = open();
    await findTitle(ASK_NOTIFICATIONS);
    await user.click(button('Turn on notifications'));
    expect(await findTitle('Bills')).toBeVisible();
    expectNoQuestion();
    expect(sent[TURN_ON]).toBeUndefined();
  });

  it('stays when the person closed the question of the phone without an answer', async () => {
    const phone = fakePhone();
    phone.answer = 'default';
    const { user } = open();
    await findTitle(ASK_NOTIFICATIONS);
    await user.click(button('Turn on notifications'));
    await waitFor(() => {
      expect(phone.asked).toBe(1);
    });
    expect(title(ASK_NOTIFICATIONS)).toBeVisible();
  });

  it('says so when the phone could not do it, and can be pressed again', async () => {
    const phone = fakePhone();
    phone.worksOnline = false;
    const { user, sent } = open();
    await findTitle(ASK_NOTIFICATIONS);
    await user.click(button('Turn on notifications'));
    expect(await screen.findByText(/This phone could not turn notifications on/)).toBeVisible();
    expect(sent[TURN_ON]).toBeUndefined();

    phone.worksOnline = true;
    await user.click(button('Turn on notifications'));
    expect(await screen.findByText(/Notifications are on for this phone/)).toBeVisible();
    expectNoQuestion();
  });

  it.each([
    ['guard', signedInAsGuard, ['announcements'], ['Your HOA posts news for guards']],
    [
      'admin',
      signedInAsAdmin,
      ['visitors', 'announcements'],
      ['Your visitor is at the gate', 'Your HOA posts news'],
    ],
  ])('What fits the person: tells a %s about what they can get', async (_, me, groups, lines) => {
    fakePhone();
    open({ me, reply: state(groups) });
    await findTitle(ASK_NOTIFICATIONS);
    expect(screen.getAllByRole('listitem').map((one) => one.textContent)).toEqual(lines);
  });

  it('Nothing to tell: opens the first page', async () => {
    fakePhone();
    const { sent } = open({ reply: state([]) });
    expect(await findTitle('Bills')).toBeVisible();
    expect(sent[STATE]).toBeDefined();
    expectNoQuestion();
  });

  it('Server does not say: opens the first page', async () => {
    fakePhone();
    open({ reply: refused(500, 'server_error', 'Something went wrong.') });
    expect(await findTitle('Bills')).toBeVisible();
    expectNoQuestion();
  });
});

describe('the guide for an iPhone', () => {
  it('Why: warns that there are no notifications without the Home Screen', async () => {
    otherBrowser(iPhoneSafari('26.1'));
    open();
    expect(await findTitle(ASK_HOME_SCREEN)).toBeVisible();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Without it, no notifications. An iPhone only shows them for an app on the Home Screen. You won’t be told when your visitor is at the gate, a payment is approved, or your HOA posts news.',
    );
    // It cannot work here.
    expect(screen.queryByRole('button', { name: 'Turn on notifications' })).toBeNull();
  });

  it.each([
    [
      'Safari with the three dots',
      iPhoneSafari('26.1'),
      [
        'Press ••• at the bottom, then Share',
        'Press View More, then Add to Home Screen',
        'Leave Open as Web App on, then press Add',
      ],
    ],
    [
      'an older Safari',
      iPhoneSafari('18.6'),
      [
        'Press the Share button at the bottom',
        'Scroll down and press Add to Home Screen',
        'Press Add at the top',
      ],
    ],
    [
      'Chrome',
      iPhoneChrome('18_6'),
      [
        'Press the Share button beside the address',
        'Press Add to Home Screen. It can be under View More',
        'Press Add. Leave Open as Web App on, if you see it',
      ],
    ],
    [
      'an iPad',
      IPAD,
      [
        'Press the Share button beside the address',
        'Press Add to Home Screen. It can be under View More',
        'Press Add. Leave Open as Web App on, if you see it',
      ],
    ],
  ])('Where to press: has the steps of %s', async (_, agent, steps) => {
    otherBrowser(agent);
    const { user } = open();
    await findTitle(ASK_HOME_SCREEN);
    await user.click(button('Show me how'));
    expect(title('Add it in three steps')).toHaveFocus();
    const shown = screen.getAllByRole('listitem').map((one) => one.children[1]?.textContent);
    expect(shown).toEqual(steps);
  });

  it.each(['the first page', 'the steps'])(
    'Not now: from %s it is gone for a week, and then comes back',
    async (from) => {
      otherBrowser(iPhoneSafari('26.1'));
      const first = open();
      await findTitle(ASK_HOME_SCREEN);
      if (from === 'the steps') {
        await first.user.click(button('Show me how'));
      }
      await first.user.click(button(NOT_NOW));
      expect(await findTitle('Bills')).toBeVisible();
      first.close();

      const now = Date.now();
      const clock = vi.spyOn(Date, 'now').mockReturnValue(now + 6 * DAY_MS);
      const second = open();
      expect(await findTitle('Bills')).toBeVisible();
      expectNoQuestion();
      second.close();

      clock.mockReturnValue(now + 8 * DAY_MS);
      open();
      expect(await findTitle(ASK_HOME_SCREEN)).toBeVisible();
      clock.mockRestore();
    },
  );

  it.each([
    ['an iPhone older than iOS 16.4', iPhoneSafari('16.3')],
    ['Chrome on an iPhone older than iOS 16.4', iPhoneChrome('16_3')],
    [
      'a browser on an iPhone whose buttons we do not know',
      iPhoneSafari('18.6').replace('Version/18.6', 'FxiOS/140.0'),
    ],
    ['a browser on a computer', 'Mozilla/5.0 (X11; Linux x86_64) Old/1.0'],
  ])('Cannot do it: %s gets no page, and the server is not asked', async (_, agent) => {
    otherBrowser(agent);
    const { sent } = open();
    expect(await findTitle('Bills')).toBeVisible();
    expectNoQuestion();
    expect(sent[STATE]).toBeUndefined();
  });

  it('On the Home Screen already: asks about notifications instead', async () => {
    fakePhone({ userAgent: iPhoneSafari('26.1') });
    Object.defineProperty(navigator, 'standalone', { value: true });
    open();
    expect(await findTitle(ASK_NOTIFICATIONS)).toBeVisible();
    expect(title(ASK_HOME_SCREEN)).not.toBeInTheDocument();
  });

  it('sends any other device from the steps to the Account page', async () => {
    fakePhone({ permission: 'granted' });
    const { address } = open({ at: '/account/home-screen' });
    await waitFor(() => {
      expect(address()).toBe('/account');
    });
  });
});

describe('the button for Android', () => {
  it('One press: brings up the question of the phone, and says where the app is', async () => {
    fakePhone({ permission: 'granted' });
    const { prompt, event } = offerApp('accepted');
    // The phone shows no bar of its own.
    expect(event.defaultPrevented).toBe(true);
    const { user } = open();
    expect(await findTitle(ASK_HOME_SCREEN)).toBeVisible();
    // It would not be true here.
    expect(screen.queryByText(/no notifications/)).toBeNull();
    expect(prompt).not.toHaveBeenCalled();
    await user.click(button('Add to Home Screen'));
    expect(await screen.findByText(/The app is on your Home Screen/)).toBeVisible();
    expect(prompt).toHaveBeenCalledOnce();
    expect(await findTitle('Bills')).toBeVisible();
  });

  it.each([
    ['in the app', NOT_NOW],
    ['in the question of the phone', 'Add to Home Screen'],
  ])('Not now: said %s, it does not come back within a week', async (_, press) => {
    fakePhone({ permission: 'granted' });
    offerApp('dismissed');
    const first = open();
    await findTitle(ASK_HOME_SCREEN);
    await first.user.click(button(press));
    expect(await findTitle('Bills')).toBeVisible();
    expect(screen.queryByText(/The app is on your Home Screen/)).toBeNull();
    first.close();

    offerApp('dismissed');
    open();
    expect(await findTitle('Bills')).toBeVisible();
    expectNoQuestion();
  });

  it('Never two in one visit: asks about notifications first, and about the Home Screen the next time', async () => {
    fakePhone();
    offerApp('accepted');
    const first = open();
    await findTitle(ASK_NOTIFICATIONS);
    await first.user.click(button(NOT_NOW));
    expect(await findTitle('Bills')).toBeVisible();
    // Also not when they come back to the first page.
    await first.user.click(screen.getByRole('link', { name: 'Account' }));
    await screen.findByText('How you sign in');
    await first.user.click(screen.getByRole('link', { name: 'Bills' }));
    expect(await findTitle('Bills')).toBeVisible();
    expectNoQuestion();
    first.close();

    open();
    expect(await findTitle(ASK_HOME_SCREEN)).toBeVisible();
  });

  it('Offer comes late: does not take the page away from someone who uses it', async () => {
    fakePhone({ permission: 'granted' });
    const { user } = open();
    expect(await findTitle('Bills')).toBeVisible();
    offerApp('accepted');
    await user.click(screen.getByRole('link', { name: 'Account' }));
    await screen.findByText('How you sign in');
    expectNoQuestion();
    // On the way in to the first page again.
    await user.click(screen.getByRole('link', { name: 'Bills' }));
    expect(await findTitle(ASK_HOME_SCREEN)).toBeVisible();
  });

  it('leaves the offer of a computer to its browser', () => {
    fakePhone({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/143.0.0.0 Safari/537.36' });
    expect(offerApp('accepted').event.defaultPrevented).toBe(false);
  });
});

describe('who is asked, and where', () => {
  it.each([
    ['a member', signedInWithRole('hoa_member', ['dues', 'gate_passes'])],
    ['a Product Owner', signedInAsProductOwner],
    ['an Estate Admin', signedInToEstate('estate_admin')],
    ['a guard of an estate', signedInToEstate('security')],
  ])('Feature is off: %s gets no page, and the server is not asked', async (_, me) => {
    fakePhone();
    offerApp('accepted');
    const { sent } = open({ me });
    await screen.findAllByRole('heading');
    expectNoQuestion();
    expect(sent[STATE]).toBeUndefined();
  });

  it('Another page: someone who opened one is not asked there', async () => {
    fakePhone();
    const { sent } = open({ at: '/account' });
    expect(
      await screen.findByRole('switch', { name: 'Notifications on this phone' }),
    ).toBeVisible();
    expect(sent[STATE]).toBeDefined();
    expectNoQuestion();
  });
});
