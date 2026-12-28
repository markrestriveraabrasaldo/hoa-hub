import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  answer,
  done,
  openApp,
  refused,
  signedIn,
  signedInAsAdmin,
  signedInAsProductOwner,
  stubBackend,
} from '../../test/open-app.tsx';
import type { DraftLot } from './draft.ts';
import type { EditorMap } from './editor-map.tsx';
import type { Shape } from './map-style.ts';

type MapProps = Parameters<typeof EditorMap>[0];

// The real map needs a graphics chip. The end-to-end tests draw on it. Here a
// test stands in for the hand that draws, through what the map was given.
const map = vi.hoisted((): { props?: MapProps } => ({}));
vi.mock('./editor-map.tsx', () => ({
  EditorMap: (props: MapProps) => {
    map.props = props;
    return <section aria-label={props.label} />;
  },
}));
const drawnOn = () => {
  if (map.props === undefined) {
    throw new Error('No map is open');
  }
  return map.props;
};
const draw = (shape: Shape) => {
  act(() => {
    drawnOn().onDraw(shape);
  });
};
const select = (key: string | null) => {
  act(() => {
    drawnOn().onSelect(key);
  });
};

const EDITOR = 'hoas/1/map-editor';
const PIN: Shape = { type: 'Point', coordinates: [120.735, 15.205] };
const SQUARE: Shape = {
  type: 'Polygon',
  coordinates: [
    [
      [120.735, 15.206],
      [120.736, 15.206],
      [120.736, 15.205],
      [120.735, 15.206],
    ],
  ],
};
const ROAD: Shape = {
  type: 'LineString',
  coordinates: [
    [120.735, 15.205],
    [120.736, 15.205],
  ],
};
const PINNED: DraftLot = {
  key: 'b3bb7e41-7c5f-4d4c-9a36-3f0b0e8f1a01',
  lotId: 1,
  lotName: 'Lot 1',
  street: 'Acacia Street',
  shape: PIN,
};
const REMOVED: DraftLot = {
  ...PINNED,
  key: 'b3bb7e41-7c5f-4d4c-9a36-3f0b0e8f1a02',
  lotId: null,
  lotName: 'Lot 40',
};

const opened = (more: object = {}) =>
  answer({
    hoaName: 'Greenfield Village',
    editor: { name: 'Ana Cruz', isYou: true },
    revision: 'first',
    publishedAt: '2026-12-09T08:00:00.000Z',
    shapes: { lots: [PINNED], places: [], roads: [] },
    lots: [
      { id: 1, name: 'Lot 1' },
      { id: 2, name: 'Lot 2' },
      { id: 3, name: 'Lot 3' },
    ],
    ...more,
  });

function backend(more: Parameters<typeof stubBackend>[0] = {}) {
  return stubBackend({
    'GET auth/me': signedInAsAdmin,
    [`POST ${EDITOR}`]: opened(),
    [`PUT ${EDITOR}`]: answer({ editor: { name: 'Ana Cruz', isYou: true }, revision: 'first' }),
    [`PATCH ${EDITOR}`]: answer({ revision: 'ignored' }),
    [`DELETE ${EDITOR}`]: done,
    ...more,
  });
}

/** Lets the time to gather changes, or to try again, go by. */
const wait = (milliseconds: number) => act(() => vi.advanceTimersByTimeAsync(milliseconds));

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  vi.useRealTimers();
});

it('opens the draft of the admin’s own HOA, with the lots that are not on it', async () => {
  backend();
  openApp('/map/edit');

  expect(await screen.findByRole('heading', { name: 'Not on map (2)' })).toBeVisible();
  expect(screen.getByText('Lot 2 · Lot 3')).toBeVisible();
  expect(
    screen.getByText('Draft · members still see the version published Dec 9, 2026'),
  ).toBeVisible();
  expect(screen.getByRole('link', { name: 'Map' })).toHaveAttribute('aria-current', 'page');
});

it('links a traced shape to a lot, and saves it by itself a moment later', async () => {
  const { sent } = backend();
  const { user } = openApp('/map/edit');
  await user.click(await screen.findByRole('button', { name: 'Trace lot' }));
  expect(drawnOn().tool).toBe('trace');

  draw(SQUARE);
  expect(screen.getByRole('heading', { name: 'Shapes without a lot (1)' })).toBeVisible();
  const lots = screen.getByRole('combobox', { name: 'Lot' });
  // A lot that is on the map cannot be picked twice.
  expect(within(lots).queryByRole('option', { name: 'Lot 1' })).toBeNull();
  await user.selectOptions(lots, 'Lot 2');
  await user.type(screen.getByLabelText('Street name (optional)'), 'Narra Street');

  expect(screen.queryByRole('heading', { name: /Shapes without a lot/ })).toBeNull();
  expect(screen.getByRole('heading', { name: 'Not on map (1)' })).toBeVisible();
  await wait(2100);
  await waitFor(() => {
    expect(screen.getByText('All changes are saved.')).toBeVisible();
  });
  const saves = sent[`PATCH ${EDITOR}`] ?? [];
  expect(saves.at(-1)).toMatchObject({
    lots: [{ lotId: 2, street: 'Narra Street', shape: SQUARE }],
    places: [],
    roads: [],
    removed: [],
  });
  expect(saves[0]).toMatchObject({ basedOn: 'first' });
  expect(localStorage).toHaveLength(0);
});

it('gives a pin its real shape, and keeps its lot and street', async () => {
  const { sent } = backend();
  const { user } = openApp('/map/edit');
  await screen.findByRole('region', { name: 'Map draft' });

  select(PINNED.key);
  await user.click(screen.getByRole('button', { name: 'Trace its shape' }));
  draw(SQUARE);
  await wait(2100);

  expect(sent[`PATCH ${EDITOR}`]).toMatchObject([
    { lots: [{ key: PINNED.key, lotId: 1, street: 'Acacia Street', shape: SQUARE }] },
  ]);
  expect(drawnOn().shapes.lots).toHaveLength(1);
});

it('adds places with one main gate, and roads, and takes them off again', async () => {
  const { sent } = backend();
  const { user } = openApp('/map/edit');
  for (const name of ['North Gate', 'South Gate']) {
    await user.click(await screen.findByRole('button', { name: 'Add place' }));
    draw(PIN);
    expect(screen.getByText('Give this place a name.')).toBeVisible();
    await user.type(screen.getByLabelText('Name'), name);
    await user.click(screen.getByRole('checkbox', { name: 'Main gate' }));
  }
  await user.type(screen.getByLabelText('Opening hours (optional)'), 'Always open');
  await user.type(screen.getByLabelText('Note (optional)'), 'Trucks use this one.');
  await wait(2100);

  const places = (sent[`PATCH ${EDITOR}`] ?? []).flatMap((save) => placesOf(save));
  expect(places.findLast(({ name }) => name === 'North Gate')).toMatchObject({
    type: 'gate',
    isMainGate: false,
  });
  expect(places.findLast(({ name }) => name === 'South Gate')).toMatchObject({
    isMainGate: true,
    openingHours: 'Always open',
    note: 'Trucks use this one.',
  });

  // A pool cannot be the main gate.
  await user.selectOptions(screen.getByLabelText('Type'), 'Pool');
  expect(screen.queryByRole('checkbox', { name: 'Main gate' })).toBeNull();

  await user.click(screen.getByRole('button', { name: 'Draw road' }));
  draw(ROAD);
  await user.click(screen.getByRole('button', { name: 'Take off the map' }));
  await user.click(screen.getByRole('button', { name: 'Take it off' }));
  expect(drawnOn().shapes.roads).toEqual([]);
  await wait(2100);
  expect(sent[`PATCH ${EDITOR}`]?.at(-1)).toMatchObject({
    places: [{ type: 'pool', isMainGate: false }],
    removed: [expect.any(String)],
  });
});

function placesOf(save: unknown): { name: string }[] {
  return save !== null && typeof save === 'object' && 'places' in save && Array.isArray(save.places)
    ? save.places
    : [];
}

it('flags a shape whose lot was removed from the lot list', async () => {
  backend({ [`POST ${EDITOR}`]: opened({ shapes: { lots: [REMOVED], places: [], roads: [] } }) });
  const { user } = openApp('/map/edit');

  await user.click(
    await screen.findByRole('button', { name: 'Lot 40: removed from the lot list' }),
  );
  expect(screen.getByText(/Lot 40 was removed from your lot list/)).toBeVisible();
  expect(drawnOn().shapes.lots).toMatchObject([{ name: 'Lot 40', mark: 'selected' }]);
});

it('keeps the work when the connection drops, tries again, and says so', async () => {
  const { sent, replies } = backend();
  const save = replies[`PATCH ${EDITOR}`];
  delete replies[`PATCH ${EDITOR}`];
  const { user } = openApp('/map/edit');
  await user.click(await screen.findByRole('button', { name: 'Trace lot' }));
  draw(SQUARE);
  await wait(2100);

  expect(screen.getByRole('alert')).toHaveTextContent('Not saved yet.');
  expect(localStorage).toHaveLength(1);
  draw(SQUARE);
  expect(drawnOn().shapes.lots).toHaveLength(3);

  if (save !== undefined) {
    replies[`PATCH ${EDITOR}`] = save;
  }
  await wait(5100);

  await waitFor(() => {
    expect(screen.getByText('All changes are saved.')).toBeVisible();
  });
  const [failed, again, next] = sent[`PATCH ${EDITOR}`] ?? [];
  // The same save, in case the first one did arrive. The rest comes after it.
  expect(again).toEqual(failed);
  expect(next).toMatchObject({ lots: [{ shape: SQUARE }] });
  expect(localStorage).toHaveLength(0);
});

it('offers what was not saved the next time, for 7 days', async () => {
  const { replies } = backend();
  delete replies[`PATCH ${EDITOR}`];
  const first = openApp('/map/edit');
  await first.user.click(await screen.findByRole('button', { name: 'Trace lot' }));
  draw(SQUARE);
  await wait(2100);
  first.close();
  // Leaving tries once more, and does not get through either.
  await wait(100);

  replies[`PATCH ${EDITOR}`] = answer({ revision: 'ignored' });
  const second = openApp('/map/edit');
  await second.user.click(await screen.findByRole('button', { name: 'Put them back' }));
  expect(drawnOn().shapes.lots).toHaveLength(2);
  await wait(2100);
  await waitFor(() => {
    expect(localStorage).toHaveLength(0);
  });
  second.close();

  delete replies[`PATCH ${EDITOR}`];
  const third = openApp('/map/edit');
  await third.user.click(await screen.findByRole('button', { name: 'Trace lot' }));
  draw(SQUARE);
  await wait(2100);
  third.close();
  vi.setSystemTime(Date.now() + 8 * 24 * 60 * 60 * 1000);
  openApp('/map/edit');
  expect(await screen.findByRole('button', { name: 'Trace lot' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Put them back' })).toBeNull();
});

it('throws away what was not saved when asked', async () => {
  const { replies, sent } = backend();
  delete replies[`PATCH ${EDITOR}`];
  const first = openApp('/map/edit');
  await first.user.click(await screen.findByRole('button', { name: 'Trace lot' }));
  draw(SQUARE);
  await wait(2100);
  first.close();
  await wait(100);
  const before = sent[`PATCH ${EDITOR}`]?.length;

  const { user } = openApp('/map/edit');
  await user.click(await screen.findByRole('button', { name: 'Throw them away' }));
  await wait(6000);

  expect(drawnOn().shapes.lots).toHaveLength(1);
  expect(localStorage).toHaveLength(0);
  expect(sent[`PATCH ${EDITOR}`]).toHaveLength(before ?? 0);
});

it('only shows the draft while someone else is editing', async () => {
  const { replies, sent } = backend({
    [`POST ${EDITOR}`]: opened({ editor: { name: 'Ben Santos', isYou: false } }),
  });
  const { user } = openApp('/map/edit');

  expect(await screen.findByText(/Ben Santos is editing\. You can only look/)).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Trace lot' })).toBeNull();
  expect(drawnOn().tool).toBeNull();

  replies[`POST ${EDITOR}`] = opened();
  await user.click(screen.getByRole('button', { name: 'Check again' }));
  expect(await screen.findByRole('button', { name: 'Trace lot' })).toBeVisible();
  // Someone who only looked has nothing to let go of.
  expect(sent[`DELETE ${EDITOR}`]).toBeUndefined();
});

it('stops when someone else took over, and keeps what was not saved on the device', async () => {
  backend({
    [`PATCH ${EDITOR}`]: refused(
      409,
      'not_editing',
      'Ben Santos is editing the map now, so your last changes were not saved.',
    ),
  });
  const { user } = openApp('/map/edit');
  await user.click(await screen.findByRole('button', { name: 'Trace lot' }));
  draw(SQUARE);
  await wait(2100);

  expect(screen.getByRole('alert')).toHaveTextContent('Ben Santos is editing the map now');
  expect(drawnOn().tool).toBeNull();
  expect(localStorage).toHaveLength(1);

  await user.click(screen.getByRole('button', { name: 'Load the latest map' }));
  expect(await screen.findByRole('button', { name: 'Put them back' })).toBeVisible();
});

it('says the editor is at work only when it is used, and lets go when it is left', async () => {
  const { sent } = backend();
  const { user } = openApp('/map/edit');
  await screen.findByRole('button', { name: 'Trace lot' });
  const first = sent[`PUT ${EDITOR}`]?.length ?? 0;
  await wait(10 * 60_000);
  expect(sent[`PUT ${EDITOR}`] ?? []).toHaveLength(first);

  await user.click(screen.getByRole('button', { name: 'Trace lot' }));
  await waitFor(() => {
    expect(sent[`PUT ${EDITOR}`]).toHaveLength(first + 1);
  });

  await user.click(screen.getByRole('link', { name: 'Audit trail' }));
  await waitFor(() => {
    expect(sent[`DELETE ${EDITOR}`]).toHaveLength(1);
  });
});

it('lets a Product Owner edit the map of an HOA, and says that its admins will see it', async () => {
  const { sent } = backend({ 'GET auth/me': signedInAsProductOwner });
  openApp('/hoas/1/map/edit');

  expect(
    await screen.findByRole('heading', { level: 1, name: 'Greenfield Village · Edit map' }),
  ).toBeVisible();
  expect(screen.getByText(/admins will see “edited by hoa-hub support”/)).toBeVisible();
  expect(screen.getByRole('link', { name: 'Exit' })).toHaveAttribute('href', '/hoas/1');
  expect(sent[`POST ${EDITOR}`]).toBeDefined();
});

it('is not a page for a member', async () => {
  const { sent } = backend({ 'GET auth/me': signedIn });
  openApp('/map/edit');

  await screen.findByRole('heading', { level: 1 });
  expect(sent[`POST ${EDITOR}`]).toBeUndefined();
});
