import { screen, waitFor, within } from '@testing-library/react';
import { focusManager } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { answer, openApp, refused, stubBackend } from '../test/open-app.tsx';
import { LIVE_SITE } from '../test/site-content.ts';
import type { HoaMap } from '../features/map/hoa-map.tsx';

type MapProps = Parameters<typeof HoaMap>[0];

// The real map needs a graphics chip. The end-to-end tests open it.
const map = vi.hoisted((): { props?: MapProps } => ({}));
vi.mock('../features/map/hoa-map.tsx', () => ({
  HoaMap: (props: MapProps) => {
    map.props = props;
    return <section aria-label={props.label} />;
  },
}));

const PASS = 'POST visitor-pass';
const OPEN = 'POST visitor-map';
const LINK = '/visit#token=made-up-token';
const GATE = { name: 'North Gate', shape: { type: 'Point', coordinates: [120.735, 15.205] } };
const LOT = { name: 'Block 5, Lot 12', shape: { type: 'Point', coordinates: [120.737, 15.205] } };
const LINE = { type: 'LineString', coordinates: [GATE.shape.coordinates, LOT.shape.coordinates] };
const way = (more: object = {}) =>
  answer({ map: { gate: GATE, lot: LOT, route: { kind: 'along_roads', line: LINE }, ...more } });
const pass = (more: object = {}) =>
  answer({
    visitorName: 'Ana Cruz',
    type: 'guest',
    people: 3,
    startsAt: '2026-12-11T06:00:00.000Z',
    endsAt: '2026-12-11T12:00:00.000Z',
    status: 'active',
    hoaName: 'Greenfield Village',
    lotName: 'Block 5, Lot 12',
    timeZone: 'Asia/Manila',
    gates: ['North Gate'],
    backupCode: 'K7Q2M9XD',
    ...more,
  });
const ended = refused(404, 'visitor_link_expired', 'This pass has ended.');

beforeEach(() => {
  delete map.props;
});

describe('a visitor’s link', () => {
  it('shows the ticket with both codes', async () => {
    stubBackend({ [PASS]: pass(), [OPEN]: way() });
    openApp(LINK);

    const ticket = within(await screen.findByRole('region', { name: 'Gate pass' }));
    expect(screen.getByRole('heading', { name: 'Show this at the gate' })).toBeVisible();
    expect(screen.getByText('Greenfield Village · No sign-in needed')).toBeVisible();
    expect(ticket.getByRole('heading', { name: 'Ana Cruz + 2' })).toBeVisible();
    expect(ticket.getByText('2–8 PM')).toBeVisible();
    expect(ticket.getByRole('img', { name: 'QR code of this pass' })).toBeVisible();
    expect(ticket.getByText('K7Q2 M9XD')).toBeVisible();
    expect(ticket.getByText('Valid')).toBeVisible();
    expect(screen.getByText(/Bring a valid ID for every person/)).toBeVisible();
  });

  it('Before signing in: has links to the privacy policy and the terms under the pass', async () => {
    stubBackend({ [PASS]: pass(), [OPEN]: way(), 'GET site': answer(LIVE_SITE) });
    openApp(LINK);

    expect(await screen.findByRole('link', { name: 'Privacy policy' })).toHaveAttribute(
      'href',
      '/privacy',
    );
    expect(screen.getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/terms');
  });

  it('keeps the ticket when the map can’t load', async () => {
    stubBackend({ [PASS]: pass(), [OPEN]: refused(500, 'internal_error', 'Something broke.') });
    openApp(LINK);

    expect(await screen.findByText('Something broke.')).toBeVisible();
    expect(screen.getByText('K7Q2 M9XD')).toBeVisible();
  });

  it('shows no codes and no map while an admin still has to approve it', async () => {
    const { sent } = stubBackend({
      [PASS]: pass({ status: 'waiting_approval', backupCode: null }),
      [OPEN]: way(),
    });
    openApp(LINK);

    expect(await screen.findByRole('heading', { name: 'Waiting for approval' })).toBeVisible();
    expect(screen.getByText(/An admin has to approve this pass first/)).toBeVisible();
    expect(screen.queryByRole('img', { name: 'QR code of this pass' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'How to get there' })).toBeNull();
    expect(sent[OPEN]).toBeUndefined();
  });

  it('opens the way from the gate to the lot, without signing in', async () => {
    const { sent } = stubBackend({ [PASS]: pass(), [OPEN]: way() });
    const { address } = openApp(LINK);

    expect(await screen.findByRole('region', { name: 'Map of the way' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'How to get there' })).toBeVisible();
    expect(screen.getByText('Use North Gate.')).toBeVisible();
    expect(screen.getByText('North Gate', { exact: true })).toBeVisible();
    expect(screen.getByText('Block 5, Lot 12')).toBeVisible();
    expect(address()).toBe('/visit');
    expect(map.props?.shapes).toMatchObject({ lots: [LOT], places: [GATE], roads: [] });
    expect(map.props?.route).toMatchObject({ line: LINE, isAlongRoads: true });
    // Nobody is asked who is signed in, and the token is in no address. The public pages are
    // asked for, for the links under the pass, and nothing is sent with that.
    expect(sent).toEqual({
      [PASS]: [{ token: 'made-up-token' }],
      [OPEN]: [{ token: 'made-up-token' }],
      'GET site': expect.arrayContaining([undefined]),
    });
  });

  it('helps someone get to the gate first, with directions in Google Maps', async () => {
    stubBackend({ [PASS]: pass(), [OPEN]: way() });
    openApp(LINK);

    const link = await screen.findByRole('link', { name: 'Directions to North Gate' });
    // Only where the gate is. Nothing about the visit or the lot leaves the page.
    expect(link).toHaveAttribute(
      'href',
      'https://www.google.com/maps/dir/?api=1&destination=15.205%2C120.735',
    );
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noreferrer');
    // The page scrolls past the map, so one finger is for the page.
    expect(map.props?.isScrolled).toBe(true);
  });

  it('has no directions when the map has no gate', async () => {
    stubBackend({
      [PASS]: pass(),
      [OPEN]: way({ gate: null, route: { kind: 'no_gate', line: null } }),
    });
    openApp(LINK);
    await screen.findByRole('region', { name: 'Map of the way' });

    expect(screen.queryByRole('link', { name: /^Directions/ })).toBeNull();
  });

  it('says so when no road leads there', async () => {
    stubBackend({ [PASS]: pass(), [OPEN]: way({ route: { kind: 'straight', line: LINE } }) });
    openApp(LINK);

    expect(
      await screen.findByText(
        'Route not available. The dashed line shows the direction from North Gate.',
      ),
    ).toBeVisible();
    expect(map.props?.route?.isAlongRoads).toBe(false);
  });

  it('shows where the lot is when its gate is not on the map', async () => {
    stubBackend({
      [PASS]: pass(),
      [OPEN]: way({ gate: null, route: { kind: 'no_gate', line: null } }),
    });
    openApp(LINK);

    expect(
      await screen.findByText('Route not available. The map shows where the lot is.'),
    ).toBeVisible();
    expect(map.props?.shapes.places).toEqual([]);
  });

  it('says so when there is no map to show', async () => {
    stubBackend({ [PASS]: pass(), [OPEN]: answer({ map: null }) });
    openApp(LINK);

    expect(await screen.findByText(/There is no map yet/)).toBeVisible();
  });

  it.each([
    ['has ended or was changed', LINK, ended],
    ['is far too long', LINK, refused(400, 'invalid_input', 'Check the details and try again.')],
    ['has no token', '/visit', pass()],
  ])('gives one plain page when it %s', async (_, address, reply) => {
    stubBackend({ [PASS]: reply, [OPEN]: way() });
    openApp(address);

    expect(await screen.findByRole('heading', { name: 'This pass has ended' })).toBeVisible();
    expect(map.props).toBeUndefined();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('takes the pass and the map away when it ended since', async () => {
    const replies = { [PASS]: pass(), [OPEN]: way() };
    stubBackend(replies);
    openApp(LINK);
    await screen.findByRole('region', { name: 'Map of the way' });

    replies[PASS] = ended;
    replies[OPEN] = ended;
    focusManager.setFocused(false);
    focusManager.setFocused(true);

    expect(await screen.findByRole('heading', { name: 'This pass has ended' })).toBeVisible();
    expect(screen.queryByRole('region', { name: 'Map of the way' })).toBeNull();
    focusManager.setFocused(undefined);
  });

  it('can be tried again after too many requests', async () => {
    const replies = {
      [PASS]: pass(),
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
