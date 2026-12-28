import { screen, waitFor } from '@testing-library/react';
import { focusManager } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { answer, openApp, refused, stubBackend } from '../../test/open-app.tsx';
import type { HoaMap } from './hoa-map.tsx';

type MapProps = Parameters<typeof HoaMap>[0];

// The real map needs a graphics chip. The end-to-end tests open it.
const map = vi.hoisted((): { props?: MapProps } => ({}));
vi.mock('./hoa-map.tsx', () => ({
  HoaMap: (props: MapProps) => {
    map.props = props;
    return <section aria-label={props.label} />;
  },
}));

const OPEN = 'POST visitor-map';
const LINK = '/visit#token=made-up-token';
const GATE = { name: 'North Gate', shape: { type: 'Point', coordinates: [120.735, 15.205] } };
const LOT = { name: 'Block 5, Lot 12', shape: { type: 'Point', coordinates: [120.737, 15.205] } };
const LINE = { type: 'LineString', coordinates: [GATE.shape.coordinates, LOT.shape.coordinates] };
const way = (more: object = {}) =>
  answer({ map: { gate: GATE, lot: LOT, route: { kind: 'along_roads', line: LINE }, ...more } });
const expired = refused(404, 'visitor_link_expired', 'This link has expired.');

beforeEach(() => {
  delete map.props;
});

describe('a visitor’s link', () => {
  it('opens the way from the gate to the lot, without signing in', async () => {
    const { sent } = stubBackend({ [OPEN]: way() });
    const { address } = openApp(LINK);

    expect(await screen.findByRole('region', { name: 'Map of the way' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'How to get there' })).toBeVisible();
    expect(screen.getByText('North Gate')).toBeVisible();
    expect(screen.getByText('Block 5, Lot 12')).toBeVisible();
    expect(address()).toBe('/visit');
    expect(map.props?.shapes).toMatchObject({ lots: [LOT], places: [GATE], roads: [] });
    expect(map.props?.route).toMatchObject({ line: LINE, isAlongRoads: true });
    // Nobody is asked who is signed in, and the token is in no address.
    expect(sent).toEqual({ [OPEN]: [{ token: 'made-up-token' }] });
  });

  it('says so when no road leads there', async () => {
    stubBackend({ [OPEN]: way({ route: { kind: 'straight', line: LINE } }) });
    openApp(LINK);

    expect(
      await screen.findByText(
        'Route not available. The dashed line shows the direction from North Gate.',
      ),
    ).toBeVisible();
    expect(map.props?.route?.isAlongRoads).toBe(false);
  });

  it('shows where the lot is when its gate is not on the map', async () => {
    stubBackend({ [OPEN]: way({ gate: null, route: { kind: 'no_gate', line: null } }) });
    openApp(LINK);

    expect(
      await screen.findByText('Route not available. The map shows where the lot is.'),
    ).toBeVisible();
    expect(map.props?.shapes.places).toEqual([]);
  });

  it('says so when there is no map to show', async () => {
    stubBackend({ [OPEN]: answer({ map: null }) });
    openApp(LINK);

    expect(await screen.findByRole('heading', { name: 'No map yet' })).toBeVisible();
  });

  it.each([
    ['has expired or was changed', LINK, expired],
    ['is far too long', LINK, refused(400, 'invalid_input', 'Check the details and try again.')],
    ['has no token', '/visit', way()],
  ])('gives one plain page when it %s', async (_, address, reply) => {
    stubBackend({ [OPEN]: reply });
    openApp(address);

    expect(await screen.findByRole('heading', { name: 'This link has expired' })).toBeVisible();
    expect(map.props).toBeUndefined();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('takes the map away when it expired since', async () => {
    const replies = { [OPEN]: way() };
    stubBackend(replies);
    openApp(LINK);
    await screen.findByRole('region', { name: 'Map of the way' });

    replies[OPEN] = expired;
    focusManager.setFocused(false);
    focusManager.setFocused(true);

    expect(await screen.findByRole('heading', { name: 'This link has expired' })).toBeVisible();
    expect(screen.queryByRole('region', { name: 'Map of the way' })).toBeNull();
    focusManager.setFocused(undefined);
  });

  it('can be tried again after too many requests', async () => {
    const replies = {
      [OPEN]: refused(429, 'too_many_visitor_requests', 'Try again in a minute.'),
    };
    stubBackend(replies);
    const { user } = openApp(LINK);
    expect(await screen.findByText('Try again in a minute.')).toBeVisible();

    replies[OPEN] = way();
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => {
      expect(screen.getByRole('region', { name: 'Map of the way' })).toBeVisible();
    });
  });
});
