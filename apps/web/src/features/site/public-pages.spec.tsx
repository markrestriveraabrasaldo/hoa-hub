import { configure, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  answer,
  notSignedIn,
  openApp,
  PEDRO_ACCOUNT,
  refused,
  signedIn,
  stubBackend,
} from '../../test/open-app.tsx';
import { LIVE_SITE } from '../../test/site-content.ts';

// jsdom cannot draw 3D. The end-to-end tests open the real village.
vi.mock('./village-scene.js', () => ({
  makeVillageScene: () => {
    throw new Error('This device cannot draw 3D.');
  },
}));

// The public pages and this screen are files of their own, read when a page first asks for them.
// On a slow machine that takes longer than the second a test waits by default.
configure({ asyncUtilTimeout: 5000 });

const SITE = 'GET site';
const live = answer(LIVE_SITE);
const notLive = answer({ site: null });
const broken = refused(500, 'unexpected', 'Something went wrong. Please try again.');
const SIGN_IN = 'Welcome home Sign in to your village';
const FLAT_VILLAGE = 'A map of lots, with the way from the gate to one of them';
const heading = (name: string | RegExp, level?: number) =>
  screen.findByRole('heading', level === undefined ? { name } : { name, level });

const links = () =>
  screen
    .queryAllByRole('link', { name: /^(Privacy policy|Terms)$/ })
    .map((link) => link.textContent);

/** A browser tells the page when a part comes near. Here every part is near at once. */
function everythingIsNear(): void {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      private readonly tell: (entries: { isIntersecting: boolean }[]) => void;

      constructor(tell: (entries: { isIntersecting: boolean }[]) => void) {
        this.tell = tell;
      }

      observe(): void {
        this.tell([{ isIntersecting: true }]);
      }

      disconnect(): void {
        // Nothing is watched here.
      }
    },
  );
}

afterEach(() => {
  // One test says that the app is installed.
  vi.restoreAllMocks();
});

describe('the home page', () => {
  it('A visitor to the site: shows the app’s name, and Sign in leads to the sign-in form', async () => {
    stubBackend({ 'GET auth/me': notSignedIn, [SITE]: live });
    const { user, address } = openApp('/');

    expect(await heading('Your village, in one app', 1)).toBeVisible();
    expect(screen.getAllByText('Maple Grove App').length).toBeGreaterThan(0);
    // The details are filled in where a text names them.
    expect(screen.getByText('One place for Maple Grove App.')).toBeVisible();
    for (const name of ['Privacy policy', 'Terms']) {
      expect(screen.getByRole('link', { name })).toHaveAttribute(
        'href',
        name === 'Terms' ? '/terms' : '/privacy',
      );
    }

    await user.click(within(screen.getByRole('main')).getByRole('link', { name: 'Sign in' }));
    expect(await heading(SIGN_IN, 1)).toBeVisible();
    expect(address()).toBe('/sign-in');
  });

  it('Going to a part: the page goes there and the menu closes', async () => {
    stubBackend({ 'GET auth/me': notSignedIn, [SITE]: live });
    const { user } = openApp('/');
    const menu = await screen.findByRole('button', { name: 'Menu' });

    await user.click(menu);
    const list = screen.getByRole('navigation', { name: 'On this page' });
    expect(list).toBeVisible();
    const wentTo: (string | null)[] = [];
    vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function (this: Element) {
      wentTo.push(this.getAttribute('data-part'));
    });
    await user.click(within(list).getByRole('button', { name: /Visitors/ }));

    expect(wentTo).toEqual(['visitors']);
    expect(list).not.toBeVisible();
    expect(screen.getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('Signed in: a signed-in person goes to the first page of their role', async () => {
    const { sent } = stubBackend({ 'GET auth/me': signedIn, [SITE]: live });
    const { address } = openApp('/');

    await waitFor(() => {
      expect(address()).toBe('/bills');
    });
    // The home page is not asked for.
    expect(sent[SITE]).toBeUndefined();
  });

  it('Not live yet: someone who is not signed in gets the sign-in form', async () => {
    stubBackend({ 'GET auth/me': notSignedIn, [SITE]: notLive });
    const { address } = openApp('/');

    expect(await heading(SIGN_IN, 1)).toBeVisible();
    expect(address()).toBe('/sign-in');
  });

  it('The pages do not load: they get the sign-in form', async () => {
    stubBackend({ 'GET auth/me': notSignedIn, [SITE]: broken });
    const { address } = openApp('/');

    expect(await heading(SIGN_IN, 1)).toBeVisible();
    expect(address()).toBe('/sign-in');
  });

  it('An installed app: opens at the sign-in form', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((media) =>
      Object.assign(new EventTarget(), {
        media,
        matches: media === '(display-mode: standalone)',
        onchange: null,
        addListener: () => undefined,
        removeListener: () => undefined,
      }),
    );
    stubBackend({ 'GET auth/me': notSignedIn, [SITE]: live });
    const { address } = openApp('/');

    expect(await heading(SIGN_IN, 1)).toBeVisible();
    expect(address()).toBe('/sign-in');
    expect(screen.queryByText('Your village, in one app')).not.toBeInTheDocument();
  });

  it('Coming back to the tab: the home page stays, and does not start over', async () => {
    const { sent, replies } = stubBackend({ 'GET auth/me': notSignedIn, [SITE]: live });
    openApp('/');
    const title = await heading('Your village, in one app', 1);

    // A real backend takes a moment, and until its answer is back there is none.
    const waiting: { answer?: () => void } = {};
    replies['GET auth/me'] = () =>
      new Promise((resolve) => {
        waiting.answer = () => {
          resolve(notSignedIn());
        };
      });
    // A browser says this when its tab is looked at again. The app then asks again who is signed in.
    window.dispatchEvent(new Event('visibilitychange'));
    await waitFor(() => {
      expect(sent['GET auth/me']).toHaveLength(2);
    });
    expect(title).toBeInTheDocument();

    waiting.answer?.();
    // When it works nothing on the page changes, so there is nothing to wait for but the answer itself.
    await new Promise((resolve) => {
      setTimeout(resolve, 100);
    });
    expect(title).toBeInTheDocument();
  });

  it('Less motion: shows each of its parts as a plain page', async () => {
    stubBackend({ 'GET auth/me': notSignedIn, [SITE]: live });
    openApp('/');

    // Every step of a visit, of the dues and of the officers' jobs is on the page at once.
    for (const name of [
      'Visit step 1',
      'Visit step 2',
      'Visit step 3',
      'Dues card 3',
      'Officer job 3',
      'Come on in',
      'Why we ask for your details',
    ]) {
      expect(await heading(name)).toBeVisible();
    }
    expect(screen.getByText('An association and its residents share one record.')).toBeVisible();
    // The slide show and its arrows belong to the page that moves.
    expect(screen.queryByRole('button', { name: 'Next photo' })).not.toBeInTheDocument();
  });

  it('No 3D: a flat drawing is in the place of the village, and the texts beside it stay', async () => {
    everythingIsNear();
    stubBackend({ 'GET auth/me': notSignedIn, [SITE]: live });
    openApp('/');

    expect(await screen.findByRole('img', { name: FLAT_VILLAGE })).toBeVisible();
    expect(await heading('Map view 1')).toBeVisible();
    expect(screen.getByText('About map view 1.')).toBeVisible();
    expect(screen.queryByText('Drag to look around')).not.toBeInTheDocument();
  });
});

describe('the privacy policy and the terms', () => {
  it('Reading the policy: shows its parts, its date and the details the owner filled in', async () => {
    stubBackend({ 'GET auth/me': notSignedIn, [SITE]: live });
    openApp('/privacy');

    expect(await heading('Privacy policy', 1)).toBeVisible();
    expect(screen.getByText('In effect from December 15, 2026')).toBeVisible();
    for (const name of ['In short', 'What we keep']) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeVisible();
    }
    expect(screen.getByText('Ask Dana Cruz at help@example.com.')).toBeVisible();
    // A line that starts with a dash is a dot, and one that starts with = is a row.
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'We keep what your HOA needs.',
      'We do not sell your details.',
    ]);
    expect(screen.getByRole('term')).toHaveTextContent('Your home');
    expect(screen.getByRole('definition')).toHaveTextContent('Your HOA and your lot');
    expect(screen.getByRole('link', { name: 'Read the terms' })).toHaveAttribute('href', '/terms');
  });

  it('shows the terms to someone who is signed in too', async () => {
    stubBackend({ 'GET auth/me': signedIn, [SITE]: live });
    openApp('/terms');

    expect(await heading('Terms', 1)).toBeVisible();
    expect(screen.getByText('Use your own account for Maple Grove App.')).toBeVisible();
    expect(screen.getByRole('heading', { level: 2, name: 'Emergencies' })).toBeVisible();
  });

  it('Not live yet: says that it is not ready, and offers the way to sign in', async () => {
    stubBackend({ 'GET auth/me': notSignedIn, [SITE]: notLive });
    openApp('/privacy');

    expect(await heading('Not ready yet', 1)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Go to sign in' })).toHaveAttribute('href', '/sign-in');
  });

  it('It does not load: says so, with a button to try again', async () => {
    const backend = stubBackend({ 'GET auth/me': notSignedIn, [SITE]: broken });
    const { user } = openApp('/terms');

    const again = await screen.findByRole('button', { name: 'Try again' });
    backend.replies[SITE] = live;
    await user.click(again);

    expect(await heading('Terms', 1)).toBeVisible();
  });
});

describe('the links from the app', () => {
  it('Before signing in: links to the privacy policy and the terms are under the form', async () => {
    stubBackend({ 'GET auth/me': notSignedIn, [SITE]: live });
    openApp('/sign-in');

    const policy = await screen.findByRole('link', { name: 'Privacy policy' });
    expect(policy).toHaveAttribute('href', '/privacy');
    // Someone in the middle of a form keeps it.
    expect(policy).toHaveAttribute('target', '_blank');
    expect(screen.getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/terms');
  });

  it('Not live: the links are not shown, and the rest of the screen works', async () => {
    const { sent } = stubBackend({
      'GET auth/me': notSignedIn,
      [SITE]: notLive,
      'POST auth/sign-in': refused(401, 'invalid_credentials', 'Invalid email or password.'),
    });
    const { user } = openApp('/sign-in');

    await user.type(await screen.findByLabelText('Email'), 'ana@example.com');
    await user.type(screen.getByLabelText('Password'), 'not-the-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText(/Invalid email or password/)).toBeVisible();
    expect(sent['POST auth/sign-in']).toHaveLength(1);
    expect(links()).toEqual([]);
  });

  it('leaves the links out when the pages did not load', async () => {
    stubBackend({ 'GET auth/me': notSignedIn, [SITE]: broken });
    openApp('/sign-in');

    expect(await heading(SIGN_IN, 1)).toBeVisible();
    await waitFor(() => {
      expect(links()).toEqual([]);
    });
  });

  it('has the links on the Account page', async () => {
    stubBackend({
      'GET auth/me': signedIn,
      'GET auth/account': answer(PEDRO_ACCOUNT),
      [SITE]: live,
    });
    openApp('/account');

    expect(await screen.findByRole('link', { name: 'Privacy policy' })).toHaveAttribute(
      'href',
      '/privacy',
    );
    expect(links()).toEqual(['Privacy policy', 'Terms']);
  });
});
