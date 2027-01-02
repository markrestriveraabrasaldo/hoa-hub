import { act, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  answer,
  openApp,
  refused,
  signedIn,
  signedInAsAdmin,
  signedInAsGuard,
  signedInAsProductOwner,
  stubBackend,
} from '../../test/open-app.tsx';
import type { HoaMap } from './hoa-map.tsx';
import type { ShapeId } from './map-style.ts';

type MapProps = Parameters<typeof HoaMap>[0];

// The real map needs a graphics chip. The end-to-end tests tap on it. Here a
// test stands in for the finger, through what the map was given.
const map = vi.hoisted((): { props?: MapProps } => ({}));
vi.mock('./hoa-map.tsx', () => ({
  HoaMap: (props: MapProps) => {
    map.props = props;
    return <section aria-label={props.label} />;
  },
}));
const drawn = () => {
  if (map.props === undefined) {
    throw new Error('No map is open');
  }
  return map.props;
};
const tap = (id: ShapeId | null) => {
  act(() => {
    drawn().onSelect?.(id);
  });
};

const MAP = 'GET hoas/1/map';
const PIN = { type: 'Point', coordinates: [120.735, 15.205] };
const LOT = { key: 'lot-1', name: 'Phase 1, Lot 4', street: 'Acacia Street', shape: PIN };
const NEIGHBOUR = { key: 'lot-2', name: 'Phase 2, Lot 14', street: null, shape: PIN };
const POOL = {
  key: 'place-1',
  type: 'pool',
  name: 'Big Pool',
  openingHours: '8 AM to 9 PM',
  note: 'Shower first.',
  hasPhoto: true,
  shape: PIN,
};
const PHOTO = 'GET hoas/1/map/places/place-1/photo';
const published = (more: object = {}) =>
  answer({
    map: { version: 1, lots: [LOT, NEIGHBOUR], places: [POOL], roads: [] },
    homeKey: LOT.key,
    ...more,
  });
const panel = () => within(screen.getByRole('region', { name: 'On the map' }));
const opened = () => screen.findByRole('region', { name: 'HOA map' });

beforeEach(() => {
  delete map.props;
});

describe('the map of a member', () => {
  it('starts with their own home, and a link to their bills', async () => {
    stubBackend({ 'GET auth/me': signedIn, [MAP]: published() });
    openApp('/map');
    await opened();

    expect(panel().getByRole('heading', { name: 'Phase 1, Lot 4' })).toBeVisible();
    expect(panel().getByText('Your home')).toBeVisible();
    expect(panel().getByText('Acacia Street')).toBeVisible();
    expect(panel().getByRole('link', { name: 'View my bills' })).toHaveAttribute('href', '/bills');
    expect(drawn().shapes.lots.map(({ mark }) => mark)).toEqual(['home', undefined]);
    expect(screen.getByRole('link', { name: 'Map' })).toHaveAttribute('aria-current', 'page');
  });

  it('shows the number of a tapped lot, and nothing about who lives there', async () => {
    stubBackend({ 'GET auth/me': signedIn, [MAP]: published() });
    openApp('/map');
    await opened();

    tap(NEIGHBOUR.key);

    expect(panel().getByRole('heading', { name: 'Phase 2, Lot 14' })).toBeVisible();
    expect(panel().queryByText('Your home')).toBeNull();
    expect(panel().queryByRole('link')).toBeNull();
    expect(drawn().selected).toBe(NEIGHBOUR.key);

    // A tap beside everything goes back to the start.
    tap(null);
    expect(panel().getByText('Your home')).toBeVisible();
  });

  it('shows a place with its type, photo, hours and note', async () => {
    stubBackend({
      'GET auth/me': signedIn,
      [MAP]: published(),
      [PHOTO]: answer({ url: 'https://files.test/pool.jpg' }),
    });
    const { user } = openApp('/map');
    await opened();

    tap(POOL.key);

    expect(panel().getByRole('heading', { name: 'Big Pool' })).toBeVisible();
    expect(panel().getByText('Pool')).toBeVisible();
    expect(panel().getByText('8 AM to 9 PM')).toBeVisible();
    expect(panel().getByText('Shower first.')).toBeVisible();
    expect(await panel().findByRole('img', { name: 'How Big Pool looks' })).toHaveAttribute(
      'src',
      'https://files.test/pool.jpg',
    );

    await user.click(panel().getByRole('button', { name: 'See it larger' }));
    const large = within(screen.getByRole('dialog', { name: 'Big Pool' }));
    expect(large.getByRole('img', { name: 'How Big Pool looks, large' })).toBeVisible();
    await user.click(large.getByRole('button', { name: 'Close' }));
    expect(panel().getByText('Shower first.')).toBeVisible();
  });

  it('closes what is open, to see more of the map', async () => {
    stubBackend({ 'GET auth/me': signedIn, [MAP]: published() });
    const { user } = openApp('/map');
    await opened();

    await user.click(panel().getByRole('button', { name: 'Close' }));
    expect(panel().queryByRole('heading')).toBeNull();
    expect(panel().getByText('Tap a lot or a place to see what it is.')).toBeVisible();
    expect(panel().queryByRole('button', { name: 'Close' })).toBeNull();

    // "My home" on the map taps it.
    tap(LOT.key);
    expect(panel().getByText('Your home')).toBeVisible();
  });

  it('says when the photo cannot be shown, and keeps the rest', async () => {
    stubBackend({
      'GET auth/me': signedIn,
      [MAP]: published(),
      [PHOTO]: refused(404, 'not_found', 'Not found.'),
    });
    openApp('/map');
    await opened();

    tap(POOL.key);

    expect(await panel().findByText('The photo could not be shown.')).toBeVisible();
    expect(panel().getByText('8 AM to 9 PM')).toBeVisible();
  });

  it('can be used with the keyboard alone', async () => {
    stubBackend({ 'GET auth/me': signedIn, [MAP]: published() });
    const { user } = openApp('/map');
    await opened();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Go to a lot' }), 'lot-2');

    expect(panel().getByRole('heading', { name: 'Phase 2, Lot 14' })).toBeVisible();
    expect(drawn().selected).toBe(NEIGHBOUR.key);
  });

  it('says that the map is coming soon until one is published', async () => {
    stubBackend({ 'GET auth/me': signedIn, [MAP]: answer({ map: null, homeKey: null }) });
    openApp('/map');

    expect(
      await screen.findByRole('heading', { name: 'Your HOA’s map is coming soon' }),
    ).toBeVisible();
    expect(screen.queryByRole('region', { name: 'HOA map' })).toBeNull();
  });
});

const DUES = 'GET hoas/1/map/dues';
const PANEL = 'GET hoas/1/map/dues/lots/14';
const dues = answer({
  lots: [
    { key: LOT.key, lotId: 14, status: 'overdue' },
    { key: NEIGHBOUR.key, lotId: 15, status: 'paid_up' },
  ],
});
const lotPanel = answer({
  balance: 300_000,
  currency: 'PHP',
  members: [
    { name: 'Leo Lim', residency: 'tenant' },
    { name: 'Maria Lim', residency: 'owner' },
  ],
});
const asAdmin = { 'GET auth/me': signedInAsAdmin, [MAP]: published({ homeKey: null }) };

describe('the dues view of an admin', () => {
  it('colors each lot, with a legend, and leaves the plain map as it was', async () => {
    const { sent } = stubBackend({ ...asAdmin, [DUES]: dues });
    const { user, address } = openApp('/map');
    await opened();
    expect(drawn().dues).toBeUndefined();
    expect(sent[DUES]).toBeUndefined();
    const { shapes } = drawn();

    await user.click(screen.getByRole('link', { name: 'Dues view' }));

    const legend = await screen.findByRole('list', { name: 'What the colors mean' });
    expect(
      within(legend)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Paid up', 'Due', 'Partly paid', 'Overdue', 'No bills']);
    expect(drawn().dues).toEqual(
      new Map([
        [LOT.key, 'overdue'],
        [NEIGHBOUR.key, 'paid_up'],
      ]),
    );
    // The same shapes, so the map does not open again and stays where it is.
    expect(drawn().shapes).toBe(shapes);

    await user.click(within(screen.getByRole('main')).getByRole('link', { name: 'Map' }));
    expect(address()).toBe('/map');
    expect(drawn().dues).toBeUndefined();
    expect(screen.queryByRole('list', { name: 'What the colors mean' })).toBeNull();
  });

  it('shows the members, the balance and the bills of a tapped lot', async () => {
    stubBackend({ ...asAdmin, [DUES]: dues, [PANEL]: lotPanel });
    openApp('/map/dues');
    await screen.findByRole('list', { name: 'What the colors mean' });

    tap(LOT.key);

    expect(panel().getByRole('heading', { name: 'Phase 1, Lot 4' })).toBeVisible();
    expect(panel().getByText('Overdue')).toBeVisible();
    expect(await panel().findByText('₱3,000.00')).toBeVisible();
    const members = within(panel().getByRole('list', { name: 'Members of Phase 1, Lot 4' }));
    expect(members.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Leo LimTenant',
      'Maria LimOwner',
    ]);
    expect(panel().getByRole('link', { name: 'Open this lot’s bills' })).toHaveAttribute(
      'href',
      '/dues/lots/14',
    );
  });

  it('says when nobody has joined for a lot', async () => {
    stubBackend({
      ...asAdmin,
      [DUES]: dues,
      [PANEL]: answer({ balance: 0, currency: 'PHP', members: [] }),
    });
    openApp('/map/dues');
    await screen.findByRole('list', { name: 'What the colors mean' });

    tap(LOT.key);

    expect(await panel().findByText('Nobody has joined for this lot yet.')).toBeVisible();
  });

  it('still shows the map when the dues cannot be loaded, and can try again', async () => {
    const { replies } = stubBackend({
      ...asAdmin,
      [DUES]: refused(500, 'server_error', 'Something went wrong.'),
    });
    const { user } = openApp('/map/dues');
    await opened();

    expect(await screen.findByRole('alert')).toHaveTextContent('Dues status unavailable');
    expect(drawn().dues).toBeUndefined();
    tap(LOT.key);
    expect(panel().getByRole('heading', { name: 'Phase 1, Lot 4' })).toBeVisible();

    replies[DUES] = dues;
    replies[PANEL] = lotPanel;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await panel().findByText('₱3,000.00')).toBeVisible();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each([
    ['a member', signedIn],
    ['a guard', signedInAsGuard],
  ])('is the plain map for %s, who asks for no dues', async (_, me) => {
    const { sent } = stubBackend({ 'GET auth/me': me, [MAP]: published() });
    openApp('/map/dues');
    await opened();

    expect(sent[DUES]).toBeUndefined();
    expect(drawn().dues).toBeUndefined();
    expect(screen.queryByRole('link', { name: 'Dues view' })).toBeNull();
  });
});

const ROUTE = 'GET hoas/1/map/lots/lot-2/route';
const WAY = { type: 'LineString', coordinates: [[120.7, 15.2], PIN.coordinates] };
const routeOf = (kind: string) =>
  answer({ gate: { key: 'gate-1', name: 'North Gate' }, kind, line: WAY });
const asGuard = { 'GET auth/me': signedInAsGuard, [MAP]: published({ homeKey: null }) };

const field = () => screen.getByRole('searchbox', { name: 'Find a lot or a place' });

describe('finding a lot', () => {
  it.each([
    ['a guard', signedInAsGuard],
    ['an admin', signedInAsAdmin],
  ])('shows %s the lot they searched for, with the way from the gate', async (_, me) => {
    stubBackend({ ...asGuard, 'GET auth/me': me, [ROUTE]: routeOf('along_roads') });
    const { user } = openApp('/map');
    await opened();

    await user.type(field(), '14');
    expect(screen.getByText('1 lot found.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Phase 2, Lot 14' }));

    expect(panel().getByRole('heading', { name: 'Phase 2, Lot 14' })).toBeVisible();
    expect(await panel().findByText('Route from')).toHaveTextContent('Route from North Gate');
    expect(drawn().route).toEqual({ to: 'lot-2', from: 'gate-1', line: WAY, isAlongRoads: true });
    // The list is gone and the field is ready for the next one.
    expect(screen.queryByRole('list', { name: 'Lots found' })).toBeNull();
    expect(field()).toHaveValue('');
    // Nothing about who lives there or what they owe.
    expect(panel().queryByText('Balance')).toBeNull();
    expect(panel().queryByText('Members')).toBeNull();

    // A tap on the map leaves the route.
    tap(LOT.key);
    expect(drawn().route).toBeUndefined();
    expect(panel().getByRole('heading', { name: 'Phase 1, Lot 4' })).toBeVisible();
  });

  it('takes the first lot with the Enter key, and says when none matches', async () => {
    stubBackend({ ...asGuard, [ROUTE]: routeOf('along_roads') });
    const { user } = openApp('/map');
    await opened();

    await user.type(field(), '99{Enter}');
    expect(screen.getByText('No lot or place on the map matches.')).toBeVisible();
    expect(drawn().selected).toBeNull();

    await user.clear(field());
    await user.type(field(), 'phase 2{Enter}');
    expect(drawn().selected).toBe('lot-2');
  });

  it('shows the way to a lot that was tapped', async () => {
    stubBackend({ ...asGuard, [ROUTE]: routeOf('along_roads') });
    const { user } = openApp('/map');
    await opened();

    tap(NEIGHBOUR.key);
    await user.click(panel().getByRole('link', { name: 'Show the route' }));

    expect(await panel().findByText('Route from')).toBeVisible();
  });

  it('starts at the gate in the address', async () => {
    stubBackend({ ...asGuard, [`${ROUTE}?from=gate-1`]: routeOf('along_roads') });
    openApp('/map?lot=lot-2&from=gate-1');

    await opened();
    expect(await panel().findByText('Route from')).toHaveTextContent('Route from North Gate');
  });

  it('shows the direction when there is no route', async () => {
    stubBackend({ ...asGuard, [ROUTE]: routeOf('straight') });
    openApp('/map?lot=lot-2');
    await opened();

    expect(await panel().findByText(/Route not available/)).toHaveTextContent(
      'The dashed line shows the direction from North Gate.',
    );
    expect(drawn().route).toMatchObject({ line: WAY, isAlongRoads: false });
  });

  it('says when the map has no gate', async () => {
    stubBackend({ ...asGuard, [ROUTE]: answer({ gate: null, kind: 'no_gate', line: null }) });
    openApp('/map?lot=lot-2');
    await opened();

    expect(await panel().findByText(/no gate on the map/)).toBeVisible();
    expect(drawn().route).toEqual({ to: 'lot-2', from: null, line: null, isAlongRoads: false });
  });

  it('keeps the lot in view when the route cannot be loaded', async () => {
    stubBackend({ ...asGuard, [ROUTE]: refused(500, 'server_error', 'Something went wrong.') });
    openApp('/map?lot=lot-2');
    await opened();

    expect(await panel().findByRole('button', { name: 'Try again' })).toBeVisible();
    expect(panel().getByRole('heading', { name: 'Phase 2, Lot 14' })).toBeVisible();
  });

  it('says when the lot in the address is not on the map', async () => {
    stubBackend(asGuard);
    openApp('/map?lot=someone-elses');
    await opened();

    expect(panel().getByRole('alert')).toHaveTextContent('That lot is not on the map.');
  });

  it('shows a member the lot and nothing about who lives there, without a route', async () => {
    const { sent } = stubBackend({ 'GET auth/me': signedIn, [MAP]: published() });
    const { user } = openApp('/map?lot=lot-2');
    await opened();
    expect(panel().getByText('Your home')).toBeVisible();

    await user.type(field(), '14');
    await user.click(screen.getByRole('button', { name: 'Phase 2, Lot 14' }));

    expect(panel().getByRole('heading', { name: 'Phase 2, Lot 14' })).toBeVisible();
    expect(panel().queryByRole('link')).toBeNull();
    expect(drawn().found).toEqual({ id: 'lot-2' });
    expect(drawn().route).toBeUndefined();
    expect(sent[ROUTE]).toBeUndefined();
  });

  it.each([
    ['a member', signedIn],
    ['a guard', signedInAsGuard],
  ])('finds a place by its name for %s, before the lots', async (_, me) => {
    stubBackend({
      'GET auth/me': me,
      [MAP]: published(),
      [PHOTO]: answer({ url: 'https://files.test/pool.jpg' }),
    });
    const { user } = openApp('/map');
    await opened();

    await user.type(field(), 'pool');
    expect(screen.getByText('1 found.')).toBeVisible();
    expect(
      within(screen.getByRole('list', { name: 'Places found' })).getByRole('button'),
    ).toHaveTextContent('Big Pool 8 AM to 9 PM');
    await user.keyboard('{Enter}');

    expect(panel().getByRole('heading', { name: 'Big Pool' })).toBeVisible();
    expect(drawn().found).toEqual({ id: POOL.key });
    expect(drawn().route).toBeUndefined();
  });

  it('finds nothing by the name of a person', async () => {
    stubBackend({ 'GET auth/me': signedIn, [MAP]: published() });
    const { user } = openApp('/map');
    await opened();

    await user.type(field(), 'Maria');

    expect(screen.getByText('No lot or place on the map matches.')).toBeVisible();
  });
});

describe('the map of someone without a lot', () => {
  it.each([
    ['a guard', signedInAsGuard],
    ['an admin', signedInAsAdmin],
  ])('has no home for %s', async (_, me) => {
    stubBackend({ 'GET auth/me': me, [MAP]: published({ homeKey: null }) });
    openApp('/map');
    await opened();

    expect(panel().queryByRole('heading')).toBeNull();
    expect(drawn().shapes.lots.every(({ mark }) => mark === undefined)).toBe(true);
    tap(LOT.key);
    expect(panel().getByRole('heading', { name: 'Phase 1, Lot 4' })).toBeVisible();
    expect(panel().queryByRole('link', { name: 'View my bills' })).toBeNull();
  });

  it('has no link to bills for an admin whose own lot is on the map', async () => {
    stubBackend({ 'GET auth/me': signedInAsAdmin, [MAP]: published() });
    openApp('/map');
    await opened();

    expect(panel().getByText('Your home')).toBeVisible();
    // The page with one's own bills is for members.
    expect(panel().queryByRole('link', { name: 'View my bills' })).toBeNull();
  });

  it('leads an admin to the editor', async () => {
    stubBackend({ 'GET auth/me': signedInAsAdmin, [MAP]: published({ homeKey: null }) });
    openApp('/map');

    expect(await screen.findByRole('link', { name: 'Edit map' })).toHaveAttribute(
      'href',
      '/map/edit',
    );
  });

  it('is not a page for a Product Owner', async () => {
    const { sent } = stubBackend({
      'GET auth/me': signedInAsProductOwner,
      'GET hoas?page=1&pageSize=50': answer({ items: [], page: 1, pageSize: 50, total: 0 }),
    });
    openApp('/map');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Estates and areas' }),
    ).toBeVisible();
    expect(sent[MAP]).toBeUndefined();
  });
});
