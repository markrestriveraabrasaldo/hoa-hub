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
    openApp('/map');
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
    expect(panel().queryByRole('link')).toBeNull();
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

    expect(await screen.findByRole('heading', { level: 1, name: 'HOAs' })).toBeVisible();
    expect(sent[MAP]).toBeUndefined();
  });
});
