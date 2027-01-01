import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  answer,
  done,
  openApp,
  refused,
  signedInAsProductOwner,
  signedInWithRole,
  stubBackend,
} from '../../test/open-app.tsx';

const NONE = answer({ items: [], total: 0 });
const HISTORY = 'GET hoas/3/features/history?page=1&pageSize=50';
const TURN = 'PUT hoas/3/features/gate_passes';

const hoaWith = (...features: string[]) =>
  answer({
    id: 3,
    name: 'Greenfield Village',
    createdAt: '2026-12-28T00:00:00.000Z',
    adminCount: 1,
    joinLink: 'https://hoa-hub.test/join/abc123',
    features,
    areas: [],
    adminInvites: [],
  });
const switches = (hasPasses: boolean) =>
  answer({
    features: [
      { id: 'dues', isOn: true, open: [] },
      {
        id: 'gate_passes',
        isOn: hasPasses,
        open: [
          { what: 'active_passes', count: 5 },
          { what: 'visitors_inside', count: 1 },
        ],
      },
      { id: 'map', isOn: true, open: [] },
    ],
  });
const changed = (isOn: boolean) =>
  answer({
    items: [
      {
        id: 1,
        at: '2027-01-01T10:55:00.000Z',
        feature: 'gate_passes',
        isOn,
        actorName: 'Sam Navarro',
      },
    ],
    total: 1,
  });

const withNews = (isOn: boolean) =>
  answer({
    features: [
      { id: 'dues', isOn: true, open: [] },
      { id: 'announcements', isOn, open: isOn ? [{ what: 'posts_showing', count: 4 }] : [] },
    ],
  });

async function openSwitches(hasPasses = true) {
  const backend = stubBackend({
    'GET auth/me': signedInAsProductOwner,
    'GET hoas?page=1&pageSize=50': NONE,
    'GET hoas/3': hasPasses ? hoaWith('dues', 'gate_passes', 'map') : hoaWith('dues', 'map'),
    'GET hoas/3/features': switches(hasPasses),
    [HISTORY]: NONE,
    [TURN]: done,
  });
  const { user } = openApp('/hoas/3');
  await user.click(await screen.findByRole('button', { name: 'Features' }));
  return { ...backend, user, passes: await screen.findByRole('switch', { name: 'Gate passes' }) };
}

/** The hoa-features spec, "Turning a feature off". */
describe('the switches of an HOA', () => {
  it('says what is still open before it turns one off', async () => {
    const { user, passes, sent, replies } = await openSwitches();
    expect(passes).toBeChecked();
    await user.click(passes);

    expect(screen.getByText('5 active passes')).toBeVisible();
    expect(screen.getByText('1 visitor still inside')).toBeVisible();
    expect(sent[TURN]).toBeUndefined();

    replies['GET hoas/3/features'] = switches(false);
    replies[HISTORY] = changed(false);
    await user.click(screen.getByRole('button', { name: 'Turn off' }));

    expect(
      await screen.findByText(/Turned off Gate passes for Greenfield Village\./),
    ).toBeVisible();
    expect(sent[TURN]).toEqual([{ isOn: false }]);
    await waitFor(() => {
      expect(screen.getByRole('switch', { name: 'Gate passes' })).not.toBeChecked();
    });
    expect(await screen.findByText('Gate passes turned off')).toBeVisible();
    expect(screen.getByText(/^Sam Navarro · Jan 1, 2027/)).toBeVisible();
  });

  it('leaves it on when they change their mind', async () => {
    const { user, passes, sent } = await openSwitches();
    await user.click(passes);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByText('5 active passes')).not.toBeInTheDocument();
    expect(passes).toBeChecked();
    expect(sent[TURN]).toBeUndefined();
  });

  it('turns one on without asking', async () => {
    const { user, passes, sent } = await openSwitches(false);
    expect(passes).not.toBeChecked();
    await user.click(passes);

    expect(await screen.findByText(/Everything from before is back\./)).toBeVisible();
    expect(sent[TURN]).toEqual([{ isOn: true }]);
  });

  it('says when it did not work, and leaves it as it is', async () => {
    const { user, passes, replies } = await openSwitches();
    replies[TURN] = refused(500, 'internal_error', 'Something went wrong. Try again.');
    await user.click(passes);
    await user.click(screen.getByRole('button', { name: 'Turn off' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong');
    expect(passes).toBeChecked();
  });

  it('Turned off with posts: has a switch for Announcements, and says how many posts are showing before it turns it off', async () => {
    const ANNOUNCEMENTS = 'PUT hoas/3/features/announcements';
    const { sent, replies } = stubBackend({
      'GET auth/me': signedInAsProductOwner,
      'GET hoas?page=1&pageSize=50': NONE,
      'GET hoas/3': hoaWith('dues', 'announcements'),
      'GET hoas/3/features': withNews(true),
      [HISTORY]: NONE,
      [ANNOUNCEMENTS]: done,
    });
    const { user } = openApp('/hoas/3');
    await user.click(await screen.findByRole('button', { name: 'Features' }));

    const news = await screen.findByRole('switch', { name: 'Announcements' });
    expect(news).toBeChecked();
    expect(screen.getByText('News from the HOA office to residents and guards')).toBeVisible();
    await user.click(news);
    expect(screen.getByText('4 announcements showing now')).toBeVisible();
    expect(
      screen.getByText(/Posts are hidden, and emails of Important posts wait\./),
    ).toBeVisible();
    expect(sent[ANNOUNCEMENTS]).toBeUndefined();

    replies['GET hoas/3/features'] = withNews(false);
    await user.click(screen.getByRole('button', { name: 'Turn off' }));
    await waitFor(() => {
      expect(screen.getByRole('switch', { name: 'Announcements' })).not.toBeChecked();
    });
    expect(sent[ANNOUNCEMENTS]).toEqual([{ isOn: false }]);
  });

  it('Turned off with devices on: has a switch for Phone notifications, and says how many people have them on', async () => {
    stubBackend({
      'GET auth/me': signedInAsProductOwner,
      'GET hoas?page=1&pageSize=50': NONE,
      'GET hoas/3': hoaWith('dues', 'phone_notifications'),
      'GET hoas/3/features': answer({
        features: [
          {
            id: 'phone_notifications',
            isOn: true,
            open: [{ what: 'people_with_notifications', count: 12 }],
          },
        ],
      }),
      [HISTORY]: NONE,
    });
    const { user } = openApp('/hoas/3');
    await user.click(await screen.findByRole('button', { name: 'Features' }));
    const phones = await screen.findByRole('switch', { name: 'Phone notifications' });
    expect(
      screen.getByText('Notifications on the phones of members, admins and guards'),
    ).toBeVisible();
    await user.click(phones);
    expect(screen.getByText('12 people with notifications on')).toBeVisible();
    expect(screen.getByText(/No phone gets a notification\./)).toBeVisible();
  });

  it('says on the page of the HOA what is off', async () => {
    stubBackend({
      'GET auth/me': signedInAsProductOwner,
      'GET hoas?page=1&pageSize=50': NONE,
      'GET hoas/3': hoaWith('dues'),
    });
    openApp('/hoas/3');
    expect(
      await screen.findByText('Off: Gate passes, Map, Announcements, Phone notifications'),
    ).toBeVisible();
  });
});

const menu = async () => within(await screen.findByRole('navigation', { name: 'Main' }));
const labels = async () =>
  (await menu()).getAllByRole('link').map((link) => link.textContent.trim());

/** The hoa-features spec, "What is off is closed and hidden". */
describe('an HOA with a feature off', () => {
  it.each([
    ['bills', ['dues', 'map'], '/bills'],
    ['passes, without dues', ['gate_passes', 'map'], '/passes'],
    ['the map, with only that', ['map'], '/map'],
    ['their account, with nothing', [], '/account'],
  ])('opens %s for a member', async (_, features, first) => {
    stubBackend({ 'GET auth/me': signedInWithRole('hoa_member', features) });
    const { address } = openApp('/');
    await waitFor(() => {
      expect(address()).toBe(first);
    });
  });

  it('leaves it out of the tabs of a member, and its pages lead back', async () => {
    stubBackend({ 'GET auth/me': signedInWithRole('hoa_member', ['gate_passes', 'map']) });
    const { address } = openApp('/bills/payments');
    await waitFor(() => {
      expect(address()).toBe('/passes');
    });
    expect(await labels()).toEqual(['Passes', 'Map', 'Account']);
  });

  it.each([
    ['/payments', ['gate_passes', 'map']],
    ['/dues/monthly', ['gate_passes', 'map']],
    ['/gate-passes/rules', ['dues', 'map']],
    ['/logbook', ['dues', 'map']],
    ['/map/edit', ['dues', 'gate_passes']],
  ])('has no %s for an HOA Admin', async (page, features) => {
    stubBackend({ 'GET auth/me': signedInWithRole('hoa_admin', features) });
    const { address } = openApp(page);
    await waitFor(() => {
      expect(address()).toBe('/requests');
    });
  });

  it('keeps the HOA Admins on a page of their own without gate passes', async () => {
    const { sent } = stubBackend({
      'GET auth/me': signedInWithRole('hoa_admin', ['dues', 'map']),
      'GET members?page=1&pageSize=50&group=guards_and_admins': NONE,
      'GET invites?page=1&pageSize=50': NONE,
      'POST invites': done,
    });
    const { user, address } = openApp('/guards-and-admins');
    expect(await screen.findByRole('heading', { level: 1, name: 'HOA Admins' })).toBeVisible();
    expect(address()).toBe('/guards-and-admins/people');
    expect((await menu()).getByRole('link', { name: 'HOA Admins' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Gates' })).not.toBeInTheDocument();
    expect(sent['GET gates?page=1&pageSize=50']).toBeUndefined();

    await user.click(screen.getByRole('button', { name: 'Invite' }));
    expect(screen.queryByRole('radio', { name: 'Security' })).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Email'), 'ana.reyes@hoa-hub.test');
    await user.click(screen.getByRole('button', { name: 'Send invite' }));
    await waitFor(() => {
      expect(sent['POST invites']).toEqual([
        { email: 'ana.reyes@hoa-hub.test', role: 'hoa_admin' },
      ]);
    });
  });

  it('tells a guard that there is no gate work', async () => {
    stubBackend({ 'GET auth/me': signedInWithRole('security', ['dues', 'map']) });
    openApp('/');
    expect(await screen.findByText('No gate work here now')).toBeVisible();
    expect(await labels()).toEqual(['Map', 'Account']);
  });

  it('has no dues view of the map without dues', async () => {
    stubBackend({
      'GET auth/me': signedInWithRole('hoa_admin', ['gate_passes', 'map']),
      'GET hoas/1/map': answer({ map: null, homeKey: null }),
    });
    const { address } = openApp('/map/dues');
    expect(await screen.findByText('Your HOA’s map is coming soon')).toBeVisible();
    expect(address()).toBe('/map');
    expect(screen.queryByRole('link', { name: 'Dues view' })).not.toBeInTheDocument();
  });

  it('leaves the page when it is turned off while the app is open', async () => {
    const before = signedInWithRole('hoa_member');
    const after = signedInWithRole('hoa_member', ['gate_passes', 'map']);
    let asked = 0;
    stubBackend({
      // Who is signed in is asked again only because the bills were refused.
      'GET auth/me': () => (asked++ === 0 ? before() : after()),
      'GET bills/own': refused(404, 'feature_off', 'Not found.'),
    });
    const { address } = openApp('/bills');
    await waitFor(() => {
      expect(address()).toBe('/passes');
    });
    expect(await labels()).not.toContain('Bills');
  });
});
