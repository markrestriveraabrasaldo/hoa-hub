import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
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
import type { DraftLot, DraftPlan } from './draft.ts';
import type { EditorMap } from './editor-map.tsx';
import type { Shape } from './map-style.ts';

type MapProps = Parameters<typeof EditorMap>[0];

// The real map needs a graphics chip. The end-to-end tests draw on it. Here a
// test stands in for the hand that draws, through what the map was given.
const map = vi.hoisted((): { props?: MapProps } => ({}));
vi.mock('./editor-map.tsx', () => ({
  EditorMap: (props: MapProps) => {
    map.props = props;
    return <section aria-label={props.label}>{props.children}</section>;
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

const PLAN_FILE = 'b3bb7e41-7c5f-4d4c-9a36-3f0b0e8f1a03';
const PHOTO_FILE = 'b3bb7e41-7c5f-4d4c-9a36-3f0b0e8f1a04';
const PLAN: DraftPlan = {
  fileKey: PLAN_FILE,
  corners: {
    type: 'MultiPoint',
    coordinates: [
      [120.73, 15.21],
      [120.74, 15.21],
      [120.74, 15.2],
      [120.73, 15.2],
    ],
  },
  opacityPercent: 60,
};
const file = (name: string, type: string) => new File(['a picture'], name, { type });

const PROBLEMS = `GET ${EDITOR}/problems`;
const PUBLISH = `POST ${EDITOR}/publish`;
const VERSIONS = `GET ${EDITOR}/versions?page=1&pageSize=50`;
const NO_PROBLEMS = { problems: [], farAway: [] };
const V5 = {
  number: 5,
  publishedAt: '2026-12-09T08:00:00.000Z',
  publishedBy: 'Ana Cruz',
  editedBySupport: false,
  isCurrent: true,
};
const V4 = {
  number: 4,
  publishedAt: '2026-12-02T08:00:00.000Z',
  publishedBy: null,
  editedBySupport: true,
  isCurrent: false,
};
const NEXT_LOT: DraftLot = {
  ...PINNED,
  key: 'b3bb7e41-7c5f-4d4c-9a36-3f0b0e8f1a05',
  lotId: 2,
  lotName: 'Lot 2',
};
const NAMELESS = {
  key: 'b3bb7e41-7c5f-4d4c-9a36-3f0b0e8f1a06',
  type: 'pool',
  name: '',
  openingHours: null,
  note: null,
  isMainGate: false,
  photoKey: null,
  shape: PIN,
};
const drawnWith = (shapes: object) =>
  opened({ shapes: { lots: [PINNED], places: [], roads: [], plan: null, ...shapes } });

const opened = (more: object = {}) =>
  answer({
    hoaName: 'Greenfield Village',
    yourAccountId: 7,
    editor: { name: 'Ana Cruz', isYou: true },
    revision: 'first',
    publishedAt: '2026-12-09T08:00:00.000Z',
    shapes: { lots: [PINNED], places: [], roads: [], plan: null },
    lots: [
      { id: 1, name: 'Lot 1' },
      { id: 2, name: 'Lot 2' },
      { id: 3, name: 'Lot 3' },
    ],
    lotAreas: [{ id: 1, name: 'Greenfield Village' }],
    ...more,
  });

function backend(more: Parameters<typeof stubBackend>[0] = {}) {
  return stubBackend({
    'GET auth/me': signedInAsAdmin,
    [`POST ${EDITOR}`]: opened(),
    [`PUT ${EDITOR}`]: answer({ editor: { name: 'Ana Cruz', isYou: true }, revision: 'first' }),
    [`PATCH ${EDITOR}`]: answer({ revision: 'ignored' }),
    [`DELETE ${EDITOR}`]: done,
    [PROBLEMS]: answer(NO_PROBLEMS),
    [VERSIONS]: answer({ items: [V5, V4], page: 1, pageSize: 50, total: 2 }),
    ...more,
  });
}

type User = ReturnType<typeof openApp>['user'];
/** The lots that are not on the map, and what has to be fixed. */
const openList = async (user: User) => {
  await user.click(await screen.findByRole('button', { name: /^Lots/ }));
};
const openFixes = async (user: User) => {
  await user.click(await screen.findByRole('button', { name: /^\d+ to fix$/ }));
};

/** Lets the time to gather changes, or to try again, go by. */
const wait = (milliseconds: number) => act(() => vi.advanceTimersByTimeAsync(milliseconds));

beforeEach(() => {
  delete map.props;
  localStorage.clear();
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  vi.useRealTimers();
});

it('opens the draft of the admin’s own HOA, with the lots that are not on it', async () => {
  backend();
  const { user } = openApp('/map/edit');

  await openList(user);
  expect(screen.getByRole('heading', { name: 'Not on map (2)' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Lot 2' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Lot 3' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
  expect(
    screen.getByText(/^Draft · members still see the version published Dec 9, 2026\./),
  ).toBeVisible();
  expect(screen.getByRole('link', { name: 'Map' })).toHaveAttribute('aria-current', 'page');
});

it('links a traced shape to a lot, and saves it by itself a moment later', async () => {
  const { sent } = backend();
  const { user } = openApp('/map/edit');
  await user.click(await screen.findByRole('button', { name: 'Trace lot' }));
  expect(drawnOn().tool).toBe('trace');

  draw(SQUARE);
  expect(screen.getByRole('button', { name: '1 to fix' })).toBeVisible();
  const lots = screen.getByRole('combobox', { name: 'Lot' });
  // A lot that is on the map cannot be picked twice.
  expect(within(lots).queryByRole('option', { name: 'Lot 1' })).toBeNull();
  await user.selectOptions(lots, 'Lot 2');
  await user.type(screen.getByLabelText('Street name (optional)'), 'Narra Street');

  expect(screen.queryByRole('button', { name: /to fix$/ })).toBeNull();
  expect(screen.getByRole('button', { name: 'Lots 2 of 3' })).toBeVisible();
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

it('keeps the work while the backend starts again, and tries again', async () => {
  const { sent, replies } = backend();
  const save = replies[`PATCH ${EDITOR}`];
  // Not from the backend, but from what stands before it.
  replies[`PATCH ${EDITOR}`] = () => new Response('<h1>Bad gateway</h1>', { status: 502 });
  const { user } = openApp('/map/edit');
  await user.click(await screen.findByRole('button', { name: 'Trace lot' }));
  draw(SQUARE);
  await wait(2100);

  expect(screen.getByRole('alert')).toHaveTextContent('Not saved yet.');

  if (save !== undefined) {
    replies[`PATCH ${EDITOR}`] = save;
  }
  await wait(5100);

  expect(await screen.findByText('All changes are saved.')).toBeVisible();
  expect(sent[`PATCH ${EDITOR}`]).toHaveLength(2);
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

it('names a road, and empties its name again', async () => {
  const { sent } = backend();
  const { user } = openApp('/map/edit');
  await user.click(await screen.findByRole('button', { name: 'Draw road' }));
  draw(ROAD);
  await user.type(screen.getByLabelText('Street name (optional)'), 'Acacia Street');
  await wait(2100);

  expect(sent[`PATCH ${EDITOR}`]?.at(-1)).toMatchObject({
    roads: [{ name: 'Acacia Street', shape: ROAD }],
  });
  expect(drawnOn().shapes.roads).toMatchObject([{ name: 'Acacia Street' }]);

  await user.clear(screen.getByLabelText('Street name (optional)'));
  await wait(2100);
  expect(sent[`PATCH ${EDITOR}`]?.at(-1)).toMatchObject({ roads: [{ name: null }] });
});

function placesOf(save: unknown): { name: string }[] {
  return save !== null && typeof save === 'object' && 'places' in save && Array.isArray(save.places)
    ? save.places
    : [];
}

it('flags a shape whose lot was removed from the lot list', async () => {
  backend({
    [`POST ${EDITOR}`]: opened({ shapes: { lots: [REMOVED], places: [], roads: [], plan: null } }),
  });
  const { user } = openApp('/map/edit');

  await openFixes(user);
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

it('never offers unsaved changes to another person on the same device', async () => {
  const { replies } = backend();
  delete replies[`PATCH ${EDITOR}`];
  const first = openApp('/map/edit');
  await first.user.click(await screen.findByRole('button', { name: 'Trace lot' }));
  draw(SQUARE);
  await wait(2100);
  first.close();
  await wait(100);

  replies[`POST ${EDITOR}`] = opened({ yourAccountId: 8 });
  const second = openApp('/map/edit');
  expect(await screen.findByRole('button', { name: 'Trace lot' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Put them back' })).toBeNull();
  second.close();
  await wait(100);

  replies[`POST ${EDITOR}`] = opened();
  openApp('/map/edit');
  expect(await screen.findByRole('button', { name: 'Put them back' })).toBeVisible();
});

it('puts a plan in the middle of the view, lines it up, and takes it off', async () => {
  const { sent } = backend({
    [`POST ${EDITOR}/plans`]: answer({ fileKey: PLAN_FILE, width: 400, height: 200 }),
    [`GET ${EDITOR}/files/${PLAN_FILE}`]: answer({ url: 'https://files.test/plan' }),
  });
  const { user } = openApp('/map/edit');
  await user.click(await screen.findByRole('button', { name: 'Plan image' }));
  expect(screen.getByText(/If owner names are written on it, remove them/)).toBeVisible();
  act(() => {
    drawnOn().onView([120.73, 15.2, 120.74, 15.21]);
  });

  await user.upload(screen.getByLabelText('Add your plan'), file('plan.png', 'image/png'));

  const opacity = await screen.findByRole('slider', { name: /Plan opacity/ });
  expect(opacity).toHaveValue('60');
  await waitFor(() => {
    expect(drawnOn().plan).toMatchObject({ url: 'https://files.test/plan', opacityPercent: 60 });
  });
  fireEvent.change(opacity, { target: { value: '25' } });
  act(() => {
    drawnOn().onPlacePlan(PLAN.corners.coordinates);
  });
  await wait(2100);
  expect(sent[`PATCH ${EDITOR}`]?.at(-1)).toMatchObject({ plan: { ...PLAN, opacityPercent: 25 } });

  await user.click(screen.getByRole('button', { name: 'Take off the plan' }));
  await user.click(screen.getByRole('button', { name: 'Take it off' }));
  expect(drawnOn().plan).toBeNull();
  await wait(2100);
  expect(sent[`PATCH ${EDITOR}`]?.at(-1)).toMatchObject({ plan: null });

  // Other changes say nothing about the plan, so it stays as it is.
  await user.click(screen.getByRole('button', { name: 'Trace lot' }));
  draw(SQUARE);
  await wait(2100);
  expect(sent[`PATCH ${EDITOR}`]?.at(-1)).not.toHaveProperty('plan');
});

it('leaves the map as it was when a plan is refused, and can send it again', async () => {
  const { sent, replies } = backend({
    [`POST ${EDITOR}/plans`]: refused(400, 'invalid_input', 'Check the form.', [
      { field: 'plan', message: 'Add a JPG, a PNG or a PDF.' },
    ]),
    [`GET ${EDITOR}/files/${PLAN_FILE}`]: answer({ url: 'https://files.test/plan' }),
  });
  const { user } = openApp('/map/edit');
  await user.click(await screen.findByRole('button', { name: 'Plan image' }));
  act(() => {
    drawnOn().onView([120.73, 15.2, 120.74, 15.21]);
  });
  await user.upload(screen.getByLabelText('Add your plan'), file('plan.png', 'image/png'));

  expect(await screen.findByText('Add a JPG, a PNG or a PDF.')).toBeVisible();
  await wait(2100);
  expect(drawnOn().plan).toBeNull();
  expect(sent[`PATCH ${EDITOR}`]).toBeUndefined();

  replies[`POST ${EDITOR}/plans`] = answer({ fileKey: PLAN_FILE, width: 400, height: 200 });
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('slider', { name: /Plan opacity/ })).toBeVisible();
});

it('says when the plan cannot be shown, and asks for a new address', async () => {
  const { sent } = backend({
    [`POST ${EDITOR}`]: opened({ shapes: { lots: [], places: [], roads: [], plan: PLAN } }),
    [`GET ${EDITOR}/files/${PLAN_FILE}`]: answer({ url: 'https://files.test/plan' }),
  });
  const { user } = openApp('/map/edit');
  await waitFor(() => {
    expect(map.props?.plan?.url).toBe('https://files.test/plan');
  });
  const asked = sent[`GET ${EDITOR}/files/${PLAN_FILE}`]?.length ?? 0;

  act(() => {
    drawnOn().onPlanMissing();
  });
  expect(screen.getByRole('alert')).toHaveTextContent('The plan image could not be shown.');
  await user.click(screen.getByRole('button', { name: 'Show the plan again' }));

  await waitFor(() => {
    expect(sent[`GET ${EDITOR}/files/${PLAN_FILE}`]).toHaveLength(asked + 1);
  });
});

it('adds a photo to a place, keeps what was typed meanwhile, and takes it off', async () => {
  const waiting: ((response: Response) => void)[] = [];
  const { sent } = backend({
    [`POST ${EDITOR}/photos`]: () =>
      new Promise((resolve) => {
        waiting.push(resolve);
      }),
    [`GET ${EDITOR}/files/${PHOTO_FILE}`]: answer({ url: 'https://files.test/photo' }),
  });
  const { user } = openApp('/map/edit');
  await user.click(await screen.findByRole('button', { name: 'Add place' }));
  draw(PIN);

  await user.upload(
    screen.getByLabelText('Add a photo (optional)'),
    file('gate.jpg', 'image/jpeg'),
  );
  // Nothing is sent before the crop page is done with it.
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(waiting).toHaveLength(0);
  await user.upload(
    screen.getByLabelText('Add a photo (optional)'),
    file('gate.jpg', 'image/jpeg'),
  );
  const crop = within(screen.getByRole('dialog', { name: 'Crop the photo' }));
  await user.click(crop.getByRole('button', { name: 'Use this photo' }));
  expect(waiting).toHaveLength(1);
  await user.type(screen.getByLabelText('Name'), 'North Gate');
  waiting[0]?.(Response.json({ fileKey: PHOTO_FILE, width: 40, height: 20 }));

  expect(await screen.findByRole('img', { name: 'How this place looks' })).toHaveAttribute(
    'src',
    'https://files.test/photo',
  );
  await wait(2100);
  expect(sent[`PATCH ${EDITOR}`]?.at(-1)).toMatchObject({
    places: [{ name: 'North Gate', photoKey: PHOTO_FILE }],
  });

  await user.click(screen.getByRole('button', { name: 'Take off the photo' }));
  await wait(2100);
  expect(sent[`PATCH ${EDITOR}`]?.at(-1)).toMatchObject({ places: [{ photoKey: null }] });
});

const undo = { name: 'Undo' };
const BLOCK: Shape = {
  type: 'Polygon',
  coordinates: [
    [
      [120.73, 15.21],
      [120.74, 15.21],
      [120.74, 15.206],
      [120.73, 15.206],
      [120.73, 15.21],
    ],
  ],
};

it('undoes a moved corner, and saves that', async () => {
  const { sent } = backend();
  const { user } = openApp('/map/edit');
  await screen.findByRole('button', { name: 'Trace lot' });
  select(PINNED.key);
  act(() => {
    drawnOn().onReshape(PINNED.key, SQUARE);
  });
  await wait(2100);

  await user.click(screen.getByRole('button', undo));

  expect(drawnOn().shapes.lots).toMatchObject([{ id: PINNED.key, shape: PIN }]);
  expect(screen.getByRole('button', undo)).toBeDisabled();
  await wait(2100);
  expect(sent[`PATCH ${EDITOR}`]?.at(-1)).toMatchObject({
    lots: [{ key: PINNED.key, lotId: 1, street: 'Acacia Street', shape: PIN }],
  });
});

it('brings a lot back that was taken off and drawn again, and never has it twice', async () => {
  backend();
  const { user } = openApp('/map/edit');
  await screen.findByRole('button', { name: 'Trace lot' });
  select(PINNED.key);
  await user.click(screen.getByRole('button', { name: 'Take off the map' }));
  await user.click(screen.getByRole('button', { name: 'Take it off' }));
  await openList(user);
  await user.click(screen.getByRole('button', { name: 'Lot 1' }));
  draw(SQUARE);
  expect(drawnOn().shapes.lots).toMatchObject([{ name: 'Lot 1', shape: SQUARE }]);

  await user.click(screen.getByRole('button', undo));
  expect(drawnOn().shapes.lots).toEqual([]);
  await user.click(screen.getByRole('button', undo));

  expect(drawnOn().shapes.lots).toMatchObject([{ id: PINNED.key, name: 'Lot 1', shape: PIN }]);
  select(PINNED.key);
  expect(screen.getByLabelText('Street name (optional)')).toHaveValue('Acacia Street');
});

it('undoes what was typed in one field at once, and shows the text from before', async () => {
  backend();
  const { user } = openApp('/map/edit');
  await screen.findByRole('button', { name: 'Trace lot' });
  select(PINNED.key);
  await user.type(screen.getByLabelText('Street name (optional)'), ' North');

  await user.click(screen.getByRole('button', undo));

  expect(screen.getByLabelText('Street name (optional)')).toHaveValue('Acacia Street');
  expect(screen.getByRole('button', undo)).toBeDisabled();
});

it('undoes up to 50 steps', async () => {
  backend();
  openApp('/map/edit');
  fireEvent.click(await screen.findByRole('button', { name: 'Trace lot' }));
  for (let count = 0; count < 51; count += 1) {
    draw(SQUARE);
  }
  for (let count = 0; count < 50; count += 1) {
    fireEvent.click(screen.getByRole('button', undo));
  }

  // The pin that was there, and the first of the 51.
  expect(drawnOn().shapes.lots).toHaveLength(2);
  expect(screen.getByRole('button', undo)).toBeDisabled();
});

it('cannot undo once someone else changed the map, also not after loading it', async () => {
  const { replies } = backend({
    [`PATCH ${EDITOR}`]: refused(409, 'draft_changed', 'This map was changed somewhere else.'),
  });
  const { user } = openApp('/map/edit');
  await user.click(await screen.findByRole('button', { name: 'Trace lot' }));
  draw(SQUARE);
  expect(screen.getByRole('button', undo)).toBeEnabled();
  await wait(2100);
  expect(screen.getByRole('button', undo)).toBeDisabled();

  replies[`PATCH ${EDITOR}`] = answer({ revision: 'ignored' });
  await user.click(screen.getByRole('button', { name: 'Load the latest map' }));
  await user.click(await screen.findByRole('button', { name: 'Put them back' }));
  expect(screen.getByRole('button', undo)).toBeDisabled();
});

it('draws the lots that are not on the map one after another', async () => {
  const { sent } = backend();
  const { user } = openApp('/map/edit');
  await openList(user);
  await user.click(screen.getByRole('button', { name: 'Lot 2' }));
  expect(drawnOn().tool).toBe('trace');
  expect(screen.getByText('Now drawing Lot 2.')).toBeVisible();

  draw(SQUARE);
  expect(screen.getByText('Now drawing Lot 3.')).toBeVisible();
  // Its lot is known, so nothing lies over the map where the next one goes.
  expect(screen.queryByRole('combobox', { name: 'Lot' })).toBeNull();
  // Undoing it makes that lot the next one again.
  await user.click(screen.getByRole('button', undo));
  expect(screen.getByText('Now drawing Lot 2.')).toBeVisible();
  draw(SQUARE);
  await user.click(screen.getByRole('button', { name: 'Drop pin' }));
  draw(PIN);

  // That was the last one.
  expect(screen.queryByText(/Now drawing/)).toBeNull();
  expect(drawnOn().tool).toBe('select');
  await openList(user);
  expect(screen.getByText('Every lot is on the map.')).toBeVisible();
  await wait(2100);
  const lots = (sent[`PATCH ${EDITOR}`] ?? []).flatMap((save) => lotsOf(save));
  expect(lots).toMatchObject([
    { lotId: 2, shape: SQUARE },
    { lotId: 3, shape: PIN },
  ]);
});

function lotsOf(save: unknown): unknown[] {
  return save !== null && typeof save === 'object' && 'lots' in save && Array.isArray(save.lots)
    ? save.lots
    : [];
}

it('stops drawing lots in a row with the select tool', async () => {
  backend();
  const { user } = openApp('/map/edit');
  await openList(user);
  await user.click(screen.getByRole('button', { name: 'Lot 2' }));
  await user.click(screen.getByRole('button', { name: 'Select' }));
  expect(screen.queryByText(/Now drawing/)).toBeNull();

  await user.click(screen.getByRole('button', { name: 'Trace lot' }));
  draw(SQUARE);
  await openFixes(user);
  expect(screen.getByRole('heading', { name: 'Shapes without a lot (1)' })).toBeVisible();
});

it('shows a split block before it is added, and undoes all of it in one step', async () => {
  const { sent } = backend();
  const { user } = openApp('/map/edit');
  await user.click(await screen.findByRole('button', { name: 'Split block' }));
  draw(BLOCK);

  await user.clear(screen.getByLabelText('Rows'));
  expect(screen.getByText('Use a whole number from 1 to 10.')).toBeVisible();
  expect(screen.queryByRole('button', { name: /^Add \d/ })).toBeNull();
  await user.type(screen.getByLabelText('Rows'), '1');
  await user.clear(screen.getByLabelText('Lots in each row'));
  await user.type(screen.getByLabelText('Lots in each row'), '3');

  expect(screen.getByText(/From Lot 2 to Lot 3\..*the last shape has no lot yet/)).toBeVisible();
  expect(drawnOn().shapes.lots.map(({ name }) => name)).toEqual(['Lot 1', 'Lot 2', 'Lot 3', '']);
  await user.click(screen.getByRole('checkbox', { name: 'Start each row from its other end' }));
  await wait(2100);
  expect(sent[`PATCH ${EDITOR}`]).toBeUndefined();

  await user.click(screen.getByRole('button', { name: 'Add 3 lots' }));
  await openFixes(user);
  expect(screen.getByRole('heading', { name: 'Not on map (0)' })).toBeVisible();
  expect(screen.getByRole('heading', { name: 'Shapes without a lot (1)' })).toBeVisible();
  await wait(2100);
  expect(sent[`PATCH ${EDITOR}`]).toMatchObject([
    { lots: [{ lotId: 2 }, { lotId: 3 }, { lotId: null }] },
  ]);

  await user.click(screen.getByRole('button', undo));
  expect(drawnOn().shapes.lots).toHaveLength(1);
  await wait(2100);
  expect(sent[`PATCH ${EDITOR}`]?.at(-1)).toMatchObject({
    lots: [],
    removed: [expect.any(String), expect.any(String), expect.any(String)],
  });
});

/** The numbers of the lots of Block 7, its northern row first. */
const northToSouth = () =>
  drawnOn()
    .shapes.lots.filter(({ name }) => name.startsWith('Block 7'))
    .map(({ name, shape }) => ({
      number: name.replace('Block 7, Lot ', ''),
      north: Math.max(...shape.coordinates.flat(2).filter((_part, index) => index % 2 === 1)),
    }))
    .toSorted((a, b) => b.north - a.north)
    .map(({ number }) => number);

it('numbers a block with odd lots on one side and even ones on the other', async () => {
  backend();
  const { user } = openApp('/map/edit');
  await user.click(await screen.findByRole('button', { name: 'Split block' }));
  draw(BLOCK);
  // Numbered by the lot list at first, because its names have no block.
  expect(screen.getByRole('radio', { name: 'Row by row' })).toBeChecked();
  expect(screen.queryByRole('radio', { name: 'Odd and even' })).toBeNull();
  expect(screen.getByText('Odd and even is for numbering by block and lot number.')).toBeVisible();
  await user.selectOptions(screen.getByLabelText('Number the lots'), 'By block and lot number');
  await user.type(screen.getByLabelText('Block'), 'Block 7');
  await user.clear(screen.getByLabelText('Lots in each row'));
  await user.type(screen.getByLabelText('Lots in each row'), '2');
  const plain = northToSouth();

  expect(screen.queryByRole('checkbox', { name: 'Swap the odd and even sides' })).toBeNull();
  await user.click(screen.getByRole('radio', { name: 'Odd and even' }));
  const picked = northToSouth();
  expect(picked).not.toEqual(plain);
  expect([picked.slice(0, 2).toSorted(), picked.slice(2).toSorted()]).toEqual(
    expect.arrayContaining([
      ['1', '3'],
      ['2', '4'],
    ]),
  );
  await user.click(screen.getByRole('checkbox', { name: 'Swap the odd and even sides' }));
  expect(northToSouth().slice(0, 2).toSorted()).toEqual(picked.slice(2).toSorted());

  await user.clear(screen.getByLabelText('Rows'));
  await user.type(screen.getByLabelText('Rows'), '3');
  expect(screen.getByText('Odd and even is for 1 or 2 rows.')).toBeVisible();
  expect(screen.queryByRole('radio', { name: 'Odd and even' })).toBeNull();
  expect(screen.getByRole('radio', { name: 'Row by row' })).toBeChecked();
});

/** The steps the note on the map says. There is one, the next. */
const nextStep = () =>
  [...screen.getByRole('region', { name: /^How to/ }).querySelectorAll('[aria-live]')].map(
    ({ textContent }) => textContent,
  );

it('says what to do with each tool, and marks the step that comes next', async () => {
  backend();
  const { user } = openApp('/map/edit');
  await user.click(await screen.findByRole('button', { name: 'Trace lot' }));
  expect(screen.getByRole('region', { name: 'How to trace a lot' })).toBeVisible();
  expect(screen.getByText('Step 1 of 3')).toBeVisible();
  expect(nextStep()).toEqual(['Tap each corner of the lot, going around it.']);
  act(() => {
    drawnOn().onDrawing(3);
  });
  expect(nextStep()).toEqual(['Press Finish lot.']);
  expect(screen.getByText('Step 2 of 3')).toBeVisible();
  act(() => {
    drawnOn().onDrawing(0);
  });
  draw(SQUARE);
  expect(nextStep()).toEqual(['Pick which lot it is in the form.']);

  await user.click(screen.getByRole('button', { name: 'Split block' }));
  expect(nextStep()).toEqual(['Tap the corner of the block where the first lot is.']);
  act(() => {
    drawnOn().onDrawing(1);
  });
  expect(nextStep()).toEqual(['Tap the other three corners, going around the block.']);
  draw(BLOCK);
  expect(nextStep()).toEqual(['Type the block’s name and how many lots it has in the form.']);
  // A late second tap on the last corner must not start another block.
  expect(drawnOn().tool).toBeNull();

  for (const tool of ['Select', 'Drop pin', 'Add place', 'Draw road', 'Plan image']) {
    await user.click(screen.getByRole('button', { name: tool }));
    expect(nextStep()).toHaveLength(1);
  }
});

const BLOCK_LOTS = `POST ${EDITOR}/lots`;

it('adds the lots of a new block to the lot list and the map together', async () => {
  const { sent } = backend({
    [BLOCK_LOTS]: answer([
      { id: 41, name: 'Block 1, Lot 1' },
      { id: 42, name: 'Block 1, Lot 2' },
    ]),
  });
  const { user } = openApp('/map/edit');
  await user.click(await screen.findByRole('button', { name: 'Split block' }));
  draw(BLOCK);
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Number the lots' }),
    'By block and lot number',
  );
  await user.clear(screen.getByLabelText('Lots in each row'));
  await user.type(screen.getByLabelText('Lots in each row'), '1');
  expect(screen.getByText(/Type the name of the block/)).toBeVisible();
  expect(screen.queryByRole('button', { name: /^Add \d/ })).toBeNull();

  await user.type(screen.getByLabelText('Block'), 'Block 1');
  expect(screen.getByText(/From Block 1, Lot 1 to Block 1, Lot 2\. They are new/)).toBeVisible();
  // One village, so there is nothing to pick.
  expect(screen.queryByRole('combobox', { name: /Village or phase/ })).toBeNull();
  expect(sent[BLOCK_LOTS]).toBeUndefined();
  await user.click(screen.getByRole('button', { name: 'Add 2 lots' }));

  await waitFor(() => {
    expect(drawnOn().shapes.lots.map(({ name }) => name)).toEqual([
      'Lot 1',
      'Block 1, Lot 1',
      'Block 1, Lot 2',
    ]);
  });
  expect(sent[BLOCK_LOTS]).toEqual([{ names: ['Block 1, Lot 1', 'Block 1, Lot 2'] }]);
  await wait(2100);
  expect(sent[`PATCH ${EDITOR}`]).toMatchObject([{ lots: [{ lotId: 41 }, { lotId: 42 }] }]);

  // They are the HOA's lots by now, so an undo only takes them off the map.
  await user.click(screen.getByRole('button', undo));
  await openList(user);
  expect(screen.getByRole('heading', { name: 'Not on map (4)' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Block 1, Lot 2' })).toBeVisible();
});

it('keeps the outlined block when its lots could not be added, and asks for their phase', async () => {
  const { sent } = backend({
    [`POST ${EDITOR}`]: opened({
      lots: [],
      shapes: { lots: [], places: [], roads: [], plan: null },
      lotAreas: [
        { id: 5, name: 'Phase 1' },
        { id: 6, name: 'Phase 2' },
      ],
    }),
    [BLOCK_LOTS]: refused(400, 'invalid_input', 'Check the fields.', [
      { field: 'areaId', message: 'Pick the village or phase this lot is in.' },
    ]),
  });
  const { user } = openApp('/map/edit');
  await user.click(await screen.findByRole('button', { name: 'Split block' }));
  draw(BLOCK);
  await user.type(screen.getByLabelText('Block'), 'Block 1');
  await user.click(screen.getByRole('button', { name: 'Add 20 lots' }));

  expect(await screen.findByText('Pick the village or phase this lot is in.')).toBeVisible();
  await user.selectOptions(screen.getByRole('combobox', { name: /Village or phase/ }), 'Phase 2');
  await user.click(screen.getByRole('button', { name: 'Add 20 lots' }));

  await waitFor(() => {
    expect(sent[BLOCK_LOTS]).toHaveLength(2);
  });
  expect(sent[BLOCK_LOTS]?.at(-1)).toMatchObject({ areaId: 6 });
  await wait(2100);
  expect(sent[`PATCH ${EDITOR}`]).toBeUndefined();
});

it('lets one lot of a split block be moved, relinked and taken off by itself', async () => {
  backend();
  const { user } = openApp('/map/edit');
  await user.click(await screen.findByRole('button', { name: 'Split block' }));
  draw(BLOCK);
  await user.clear(screen.getByLabelText('Lots in each row'));
  await user.type(screen.getByLabelText('Lots in each row'), '1');
  await user.click(screen.getByRole('button', { name: 'Add 2 lots' }));
  await user.click(screen.getByRole('button', { name: 'Select' }));
  const [, first, second] = drawnOn().shapes.lots;
  const key = String(first?.id);

  select(key);
  act(() => {
    drawnOn().onReshape(key, SQUARE);
  });
  await user.selectOptions(screen.getByRole('combobox', { name: 'Lot' }), 'Pick a lot');
  expect(drawnOn().shapes.lots[1]).toMatchObject({ name: '', shape: SQUARE });
  expect(drawnOn().shapes.lots[2]).toEqual(second);

  await user.click(screen.getByRole('button', { name: 'Take off the map' }));
  await user.click(screen.getByRole('button', { name: 'Take it off' }));
  expect(drawnOn().shapes.lots).toHaveLength(2);
});

it('leaves the draft as it was when a split is cancelled or the block is not usable', async () => {
  const { sent } = backend();
  const { user } = openApp('/map/edit');
  await user.click(await screen.findByRole('button', { name: 'Split block' }));
  draw(SQUARE);
  expect(screen.getByRole('alert')).toHaveTextContent('This block cannot be split.');

  draw(BLOCK);
  expect(screen.queryByRole('alert')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Cancel' }));

  expect(drawnOn().shapes.lots).toHaveLength(1);
  expect(screen.getByRole('button', undo)).toBeDisabled();
  await wait(2100);
  expect(sent[`PATCH ${EDITOR}`]).toBeUndefined();
});

const RECT: Shape = {
  type: 'Polygon',
  coordinates: [
    [
      [120.735, 15.205],
      [120.7351, 15.205],
      [120.7351, 15.2048],
      [120.735, 15.2048],
      [120.735, 15.205],
    ],
  ],
};
const LOT_1 = { ...PINNED, lotId: 11, lotName: 'Block 7, Lot 1', shape: RECT };
const BLOCK_7 = [1, 2, 3].map((number) => ({
  id: 10 + number,
  name: `Block 7, Lot ${String(number)}`,
}));
const withLot1 = (more: object = {}) => ({
  [`POST ${EDITOR}`]: opened({
    lots: BLOCK_7,
    shapes: { lots: [LOT_1], places: [], roads: [], plan: null },
    ...more,
  }),
});
/** Presses the + on this side, as the map tells it. */
const putOn = (name: string) => {
  act(() => {
    const { spots, onCopy } = drawnOn();
    onCopy(spots.find((spot) => spot.name === name)?.side ?? -1);
  });
};
const spotNames = () =>
  drawnOn()
    .spots.map(({ name }) => name)
    .toSorted();
const lotNames = () => drawnOn().shapes.lots.map(({ name }) => name);

it('copies a lot to a free side, again and again, and takes a copy back', async () => {
  const { sent } = backend(withLot1());
  const { user } = openApp('/map/edit');
  await screen.findByRole('region', { name: 'Map draft' });
  select(LOT_1.key);
  expect(drawnOn().spots).toEqual([]);
  await user.click(screen.getByRole('button', { name: 'Copy this lot' }));
  expect(spotNames()).toEqual(['east', 'north', 'south', 'west']);
  expect(nextStep()).toEqual(['Press + on the side where the next lot is.']);
  expect(screen.getByLabelText('The next copy is')).toHaveDisplayValue('Block 7, Lot 2');

  putOn('east');
  expect(lotNames()).toEqual(['Block 7, Lot 1', 'Block 7, Lot 2']);
  // The first lot is on its west side.
  expect(spotNames()).toEqual(['east', 'north', 'south']);
  expect(screen.getByLabelText('The next copy is')).toHaveDisplayValue('Block 7, Lot 3');
  putOn('east');
  expect(lotNames()).toHaveLength(3);
  expect(screen.getByText(/3 of 3 lots on the map\./)).toBeVisible();

  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(lotNames()).toEqual(['Block 7, Lot 1', 'Block 7, Lot 2']);
  // It goes on from the lot before.
  expect(spotNames()).toEqual(['east', 'north', 'south']);
  await user.click(screen.getByRole('button', { name: 'Done copying' }));
  expect(drawnOn().spots).toEqual([]);
  expect(screen.getByRole('combobox', { name: 'Lot' })).toHaveDisplayValue('Block 7, Lot 2');
  await wait(2100);
  expect(sent[`PATCH ${EDITOR}`]).toMatchObject([{ lots: [{ lotId: 12, street: null }] }]);
});

it('skips every other number for a copy, and takes the lot that was picked', async () => {
  backend(withLot1());
  const { user } = openApp('/map/edit');
  await screen.findByRole('region', { name: 'Map draft' });
  select(LOT_1.key);
  await user.click(screen.getByRole('button', { name: 'Copy this lot' }));
  await user.click(screen.getByRole('checkbox', { name: /^Skip every other number/ }));
  expect(screen.getByLabelText('The next copy is')).toHaveDisplayValue('Block 7, Lot 3');
  await user.selectOptions(screen.getByLabelText('The next copy is'), 'Block 7, Lot 2');
  putOn('north');
  expect(lotNames()).toEqual(['Block 7, Lot 1', 'Block 7, Lot 2']);
  await user.selectOptions(screen.getByLabelText('The next copy is'), 'No lot yet');
  putOn('north');
  expect(lotNames()).toEqual(['Block 7, Lot 1', 'Block 7, Lot 2', '']);
});

it('adds a copy that is not on the lot list yet to the list too, or says why it cannot', async () => {
  const { sent, replies } = backend({
    ...withLot1({ lots: BLOCK_7.slice(0, 1) }),
    [BLOCK_LOTS]: refused(400, 'invalid_input', 'Something went wrong.'),
  });
  const { user } = openApp('/map/edit');
  await screen.findByRole('region', { name: 'Map draft' });
  select(LOT_1.key);
  await user.click(screen.getByRole('button', { name: 'Copy this lot' }));
  expect(screen.getByText('Block 7, Lot 2 is new, so it goes on the lot list too.')).toBeVisible();
  putOn('east');
  expect(await screen.findByText('Something went wrong.')).toBeVisible();
  expect(lotNames()).toEqual(['Block 7, Lot 1']);

  replies[BLOCK_LOTS] = answer([{ id: 12, name: 'Block 7, Lot 2' }]);
  putOn('east');
  await waitFor(() => {
    expect(lotNames()).toEqual(['Block 7, Lot 1', 'Block 7, Lot 2']);
  });
  expect(sent[BLOCK_LOTS]?.at(-1)).toEqual({ names: ['Block 7, Lot 2'] });
  expect(screen.getByText(/2 of 2 lots on the map\./)).toBeVisible();
});

it('offers no copy of a pin or of a lot without 4 corners', async () => {
  backend(
    withLot1({
      shapes: { lots: [{ ...LOT_1, shape: SQUARE }], places: [], roads: [], plan: null },
    }),
  );
  openApp('/map/edit');
  await screen.findByRole('region', { name: 'Map draft' });
  select(LOT_1.key);
  expect(screen.queryByRole('button', { name: 'Copy this lot' })).toBeNull();
  expect(screen.getByText('Only a lot with 4 corners can be copied.')).toBeVisible();
});

it('shows how many lots of each block are on the map', async () => {
  backend(
    withLot1({
      lots: [...BLOCK_7, { id: 21, name: 'Block 9, Lot 1' }, { id: 22, name: 'Clubhouse lot' }],
    }),
  );
  const { user } = openApp('/map/edit');
  await openList(user);
  expect(screen.getByRole('heading', { name: 'Lots on the map' })).toBeVisible();
  const rows = within(screen.getByRole('list', { name: 'Blocks' })).getAllByRole('listitem');
  expect(rows.map(({ textContent }) => textContent)).toEqual([
    'Block 71 of 3',
    'Block 90 of 1',
    'Other lots0 of 1',
  ]);
});

it('publishes what is on the screen, saved first, and can go on editing', async () => {
  const { sent } = backend({ [PUBLISH]: answer({ published: 6 }) });
  const { user } = openApp('/map/edit');
  await screen.findByRole('region', { name: 'Map draft' });
  select(PINNED.key);
  await user.click(screen.getByRole('button', { name: 'Trace its shape' }));
  draw(SQUARE);

  // Not waiting for the change to save itself.
  await user.click(screen.getByRole('button', { name: 'Publish' }));

  expect(await screen.findByText(/Members now see version 6/)).toBeVisible();
  const [save] = sent[`PATCH ${EDITOR}`] ?? [];
  expect(save).toMatchObject({ lots: [{ shape: SQUARE }] });
  // The draft as of that save.
  const [published] = sent[PUBLISH] ?? [];
  expect(published).toMatchObject({ isFarConfirmed: false });
  expect(save).toHaveProperty('saveId', Object(published).basedOn);
  expect(screen.queryByRole('region', { name: 'Map draft' })).toBeNull();

  await user.click(screen.getByRole('button', { name: 'Edit the map again' }));
  expect(await screen.findByRole('region', { name: 'Map draft' })).toBeVisible();
  expect(sent[`POST ${EDITOR}`]).toHaveLength(2);
});

it('publishes nothing while the last changes cannot be saved', async () => {
  const { sent } = backend({
    [`PATCH ${EDITOR}`]: refused(503, 'unexpected', 'Try again later.'),
  });
  const { user } = openApp('/map/edit');
  await screen.findByRole('region', { name: 'Map draft' });
  draw(SQUARE);

  await user.click(screen.getByRole('button', { name: 'Publish' }));

  expect(await screen.findByText(/nothing was published/)).toBeVisible();
  expect(sent[PUBLISH]).toBeUndefined();
});

it('marks what has to be fixed on the map, in words, and opens it when tapped', async () => {
  const problems = [
    { kind: 'lots_overlap', key: PINNED.key, otherKey: NEXT_LOT.key },
    { kind: 'lot_crosses_itself', key: NEXT_LOT.key },
    { kind: 'place_name', key: NAMELESS.key },
  ];
  backend({
    [`POST ${EDITOR}`]: drawnWith({ lots: [PINNED, NEXT_LOT], places: [NAMELESS] }),
    [PROBLEMS]: answer({ problems, farAway: [] }),
    [PUBLISH]: answer({ published: null, problems, farAway: [] }),
  });
  const { user } = openApp('/map/edit');

  await openFixes(user);
  expect(screen.getByRole('heading', { name: 'Fix before publishing (3)' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Lot 1 overlaps Lot 2' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'The outline of Lot 2 crosses itself' })).toBeVisible();
  expect(drawnOn().shapes.lots.map(({ mark }) => mark)).toEqual(['problem', 'problem']);
  expect(drawnOn().shapes.places.map(({ mark }) => mark)).toEqual(['problem']);

  await user.click(screen.getByRole('button', { name: 'Publish' }));
  expect(await screen.findByText(/3 things have to be fixed first/)).toBeVisible();

  await user.click(screen.getByRole('button', { name: /^A place without a name/ }));
  expect(drawnOn().selected).toBe(NAMELESS.key);

  // What was taken off is no problem any more, also before that is saved.
  await user.click(screen.getByRole('button', { name: 'Take off the map' }));
  await user.click(screen.getByRole('button', { name: 'Take it off' }));
  expect(screen.getByRole('button', { name: '2 to fix' })).toBeVisible();
  // The list is there again for the next one.
  expect(screen.getByRole('heading', { name: 'Fix before publishing (2)' })).toBeVisible();
  expect(screen.queryByText(/Nothing was published/)).toBeNull();
});

it('checks again after each save', async () => {
  let isFixed = false;
  backend({
    [PROBLEMS]: () =>
      answer({
        problems: isFixed ? [] : [{ kind: 'lot_crosses_itself', key: PINNED.key }],
        farAway: [],
      })(),
  });
  openApp('/map/edit');
  await screen.findByRole('button', { name: '1 to fix' });

  isFixed = true;
  act(() => {
    drawnOn().onReshape(PINNED.key, SQUARE);
  });
  await wait(2100);

  await waitFor(() => {
    expect(screen.queryByRole('button', { name: /to fix$/ })).toBeNull();
  });
});

it('asks before publishing something far from the rest', async () => {
  const { sent } = backend({
    [PUBLISH]: answer({ published: null, problems: [], farAway: [PINNED.key] }),
  });
  const { user } = openApp('/map/edit');
  await user.click(await screen.findByRole('button', { name: 'Publish' }));

  expect(
    await screen.findByRole('group', { name: /More than 2 km from the rest of the map: Lot 1/ }),
  ).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Look at the map again' }));
  await user.click(screen.getByRole('button', { name: 'Publish' }));
  await user.click(await screen.findByRole('button', { name: 'Publish anyway' }));

  await waitFor(() => {
    expect(sent[PUBLISH]).toMatchObject([
      { isFarConfirmed: false },
      { isFarConfirmed: false },
      { isFarConfirmed: true },
    ]);
  });
});

it('lists the versions, and publishes an earlier one again after asking', async () => {
  const { sent } = backend({ [`POST ${EDITOR}/versions/4/restore`]: answer({ published: 6 }) });
  const { user } = openApp('/map/edit');
  await user.click(await screen.findByRole('button', { name: 'Versions' }));
  const versions = within(await screen.findByRole('list', { name: 'Versions' }));
  expect(versions.getByText('Dec 9, 2026 by Ana Cruz · Members see this one')).toBeVisible();
  expect(versions.getByText('Dec 2, 2026 · Edited by hoa-hub support')).toBeVisible();
  expect(versions.queryByRole('button', { name: 'Restore version 5' })).toBeNull();

  await user.click(versions.getByRole('button', { name: 'Restore version 4' }));
  expect(sent[`POST ${EDITOR}/versions/4/restore`]).toBeUndefined();
  await user.click(versions.getByRole('button', { name: 'Publish it again' }));

  expect(
    await screen.findByText(/Members now see version 6, which is version 4 again/),
  ).toBeVisible();
  expect(sent[`POST ${EDITOR}/versions/4/restore`]).toEqual([{ basedOn: 'first' }]);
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
  expect(screen.getByText('You edit as support.').parentElement).toHaveTextContent(
    'The admins of Greenfield Village will see that.',
  );
  expect(screen.getByRole('button', { name: 'Publish as support' })).toBeVisible();
  expect(screen.getByRole('link', { name: 'Back to Greenfield Village' })).toHaveAttribute(
    'href',
    '/hoas/1',
  );
  expect(sent[`POST ${EDITOR}`]).toBeDefined();
});

it('is not a page for a member', async () => {
  const { sent } = backend({ 'GET auth/me': signedIn });
  openApp('/map/edit');

  await screen.findByRole('heading', { level: 1 });
  expect(sent[`POST ${EDITOR}`]).toBeUndefined();
});

it('keeps the tools in place while one picks a tool, and says which one is in hand', async () => {
  backend();
  const { user } = openApp('/map/edit');
  const tools = await screen.findByRole('group', { name: 'Tools' });
  const buttons = within(tools).getAllByRole('button');
  for (const name of ['Trace lot', 'Drop pin', 'Plan image', 'Select']) {
    await user.click(within(tools).getByRole('button', { name }));
    expect(within(tools).getByRole('button', { pressed: true })).toHaveAccessibleName(name);
  }

  // The same buttons, so that nothing comes in again.
  expect(screen.getByRole('group', { name: 'Tools' })).toBe(tools);
  expect(within(tools).getAllByRole('button')).toEqual(buttons);
});

it('opens one thing at a time beside the map, and closes it', async () => {
  backend();
  const { user } = openApp('/map/edit');
  const close = { name: 'Close' };
  const list = await screen.findByRole('button', { name: /^Lots/ });
  expect(screen.queryByRole('button', close)).toBeNull();

  await user.click(list);
  expect(list).toHaveAttribute('aria-expanded', 'true');
  await user.click(screen.getByRole('button', { name: 'Versions' }));
  expect(await screen.findByRole('list', { name: 'Versions' })).toBeVisible();
  expect(screen.queryByRole('heading', { name: /^Not on map/ })).toBeNull();
  select(PINNED.key);
  expect(screen.getByRole('combobox', { name: 'Lot' })).toBeVisible();
  expect(screen.queryByRole('list', { name: 'Versions' })).toBeNull();
  await user.click(screen.getByRole('button', close));
  expect(drawnOn().selected).toBeNull();
  expect(screen.queryByRole('button', close)).toBeNull();

  await user.click(list);
  await user.click(screen.getByRole('button', close));
  expect(screen.queryByRole('heading', { name: /^Not on map/ })).toBeNull();
  expect(list).toHaveFocus();
});

it('shows the list again after what was opened from it is closed', async () => {
  backend({
    [`POST ${EDITOR}`]: opened({ shapes: { lots: [REMOVED], places: [], roads: [], plan: null } }),
  });
  const { user } = openApp('/map/edit');
  await openFixes(user);
  const inList = { name: 'Lot 40: removed from the lot list' };
  await user.click(screen.getByRole('button', inList));
  expect(screen.queryByRole('button', inList)).toBeNull();

  await user.click(screen.getByRole('button', { name: 'Close' }));
  expect(screen.getByRole('button', inList)).toBeVisible();
});

it('leaves the map free while something is drawn', async () => {
  backend();
  const { user } = openApp('/map/edit');
  await user.click(await screen.findByRole('button', { name: 'Plan image' }));
  expect(screen.getByLabelText('Add your plan')).toBeVisible();
  // Closed, the plan stays the tool in hand, so that it can be lined up.
  await user.click(screen.getByRole('button', { name: 'Close' }));
  expect(drawnOn().tool).toBe('plan');

  await openList(user);
  await user.click(screen.getByRole('button', { name: 'Trace lot' }));
  act(() => {
    drawnOn().onDrawing(1);
  });
  expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
});
