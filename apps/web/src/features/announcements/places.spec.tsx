import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  answer,
  openApp,
  refused,
  signedIn,
  signedInAsAdmin,
  signedInAsProductOwner,
  stubBackend,
} from '../../test/open-app.tsx';
import { placesText, shortPlacesText } from './places.ts';

const FACTS = 'GET announcements/about-new';
const PLACES = 'GET announcements/places';
const SEND = 'POST announcements';
const SHOWING = 'GET announcements?part=showing&page=1';
const facts = answer({
  today: '2027-01-02',
  readers: { everyone: 120, residents: 112 },
  importantLeft: 3,
});
const PHASE_1 = {
  areaId: 11,
  name: 'Phase 1',
  residents: 20,
  blocks: [
    { block: '5', residents: 9 },
    { block: '5A', residents: 1 },
    { block: '6', residents: 4 },
  ],
};
const PHASE_2 = { areaId: 12, name: 'Phase 2', residents: 47, blocks: [] };
const choices = { areas: [PHASE_1, PHASE_2], lotsWithoutBlock: 6, guards: 4 };
const ADMIN = {
  audience: 'places',
  guardsSee: false,
  hasEnded: false,
  endDatePassed: false,
  endedOn: null,
  postedBy: 'Maria Lim',
  seenBy: { seen: 2, readers: 6 },
};
const WATER = {
  id: 4,
  title: 'No water on Saturday',
  text: 'The water company repairs the main line.',
  hasPhoto: false,
  isPinned: false,
  isImportant: false,
  postedOn: '2027-01-02',
  editedOn: null,
  endsOn: null,
  isNew: false,
  places: ['Phase 1, Block 5', 'Phase 2'],
};
const page = (items: readonly object[]) =>
  answer({ items, total: items.length, today: '2027-01-02' });
/** With plain spaces in place of those that keep a block and its number together. */
const plain = (text: string) => text.replaceAll('\u00A0', ' ');
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const third = () => screen.queryByRole('radio', { name: /Some (phases or )?blocks|Some phases/ });
const reaches = (text: string) => {
  expect(screen.getByText('Reaches').parentElement).toHaveTextContent(`Reaches${text}`);
};

/** Opens the form, writes the words, and picks the third choice. */
async function openForm(places: object = choices) {
  const backend = stubBackend({
    'GET auth/me': signedInAsAdmin,
    [FACTS]: facts,
    [PLACES]: answer(places),
    [SEND]: answer({ id: 4 }),
    'GET announcements/4': answer({ ...WATER, admin: ADMIN }),
  });
  const app = openApp('/announcements/new');
  await app.user.type(await screen.findByLabelText('Title'), 'No water on Saturday');
  await app.user.type(screen.getByLabelText('Text'), 'Repairs.');
  await app.user.click(await screen.findByRole('radio', { name: /^Some/ }));
  return { ...app, ...backend };
}

describe('posting to phases and blocks', () => {
  beforeEach(() => {
    vi.useRealTimers();
  });

  it('Post to two places, and Number of people: picks a phase and a block, asks first and sends both', async () => {
    const { user, sent } = await openForm();
    expect(screen.getByText('Only the residents who live there')).toBeVisible();
    reaches('0 residents');

    await user.click(screen.getByRole('checkbox', { name: 'Phase 2' }));
    reaches('47 residents');
    await user.click(button('Show the blocks of Phase 1'));
    await user.click(button('Block 5'));
    reaches('56 residents');
    expect(screen.getByRole('checkbox', { name: 'Phase 1' })).toBePartiallyChecked();

    await user.click(button('Post announcement'));
    const question = screen.getByRole('group', { name: 'Post this to 56 residents now?' });
    expect(question).toHaveTextContent('For Phase 1, Block 5 and Phase 2. Guards do not see it.');
    expect(sent[SEND]).toBeUndefined();
    await user.click(button('Post now'));

    await waitFor(() => {
      expect(sent[SEND]).toHaveLength(1);
    });
    expect(sent[SEND]?.[0]).toMatchObject({
      audience: 'places',
      places: JSON.stringify([
        { areaId: 12, block: null },
        { areaId: 11, block: '5' },
      ]),
      guardsSee: 'false',
    });
  });

  it('Guards chosen: the switch starts off, and the question says it', async () => {
    const { user, sent } = await openForm();
    const guards = screen.getByRole('switch', { name: 'Guards see it too' });
    expect(guards).not.toBeChecked();
    expect(screen.getByText('Off: no guard sees it.')).toBeVisible();

    await user.click(guards);
    await user.click(screen.getByRole('checkbox', { name: 'Phase 2' }));
    reaches('47 residents and 4 guards');
    await user.click(button('Post announcement'));
    expect(screen.getByText(/4 guards of your HOA see it too/)).toBeVisible();
    await user.click(button('Post now'));

    await waitFor(() => {
      expect(sent[SEND]?.[0]).toMatchObject({ guardsSee: 'true' });
    });
  });

  it('Phase and one of its blocks: a whole phase has all its blocks, and one can be taken off', async () => {
    const { user } = await openForm();
    await user.click(button('Show the blocks of Phase 1'));
    await user.click(button('Block 6'));
    await user.click(screen.getByRole('checkbox', { name: 'Phase 1' }));

    // Counted once.
    reaches('20 residents');
    expect(button('Block 5')).toHaveAttribute('aria-pressed', 'true');
    await user.click(button('Block 5'));

    expect(button('Block 5')).toHaveAttribute('aria-pressed', 'false');
    expect(button('Block 5A')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('checkbox', { name: 'Phase 1' })).not.toBeChecked();
    reaches('5 residents');
    await user.click(button('Hide the blocks of Phase 1'));
    expect(screen.queryByRole('button', { name: 'Block 5' })).not.toBeInTheDocument();
  });

  it('Nothing picked: says what to do, and asks nothing yet', async () => {
    const { user, sent } = await openForm();

    await user.click(button('Post announcement'));

    const message = 'Choose at least one phase or block.';
    expect(screen.getByText(message)).toBeVisible();
    expect(
      screen.getByRole('group', { name: 'Which phases or blocks' }),
    ).toHaveAccessibleDescription(message);
    expect(screen.queryByRole('button', { name: 'Post now' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Phase 2' }));
    expect(screen.queryByText(message)).not.toBeInTheDocument();
    expect(sent[SEND]).toBeUndefined();
  });

  it('Nobody lives there yet: says so, and can still post', async () => {
    const empty = { ...PHASE_2, residents: 0 };
    const { user } = await openForm({ ...choices, areas: [PHASE_1, empty] });

    await user.click(screen.getByRole('checkbox', { name: 'Phase 2' }));
    expect(screen.getByText(/No resident lives there yet/)).toBeVisible();
    await user.click(button('Post announcement'));

    expect(
      screen.getByRole('group', { name: 'Post this now? No resident lives there yet.' }),
    ).toBeVisible();
    expect(button('Post now')).toBeVisible();
  });

  it('Name without a block: says how many lots only their phase reaches', async () => {
    await openForm();

    expect(
      screen.getByText('6 lots have no block in their name. Only their phase reaches them.'),
    ).toBeVisible();
  });

  it('shows the blocks at once in a village without phases', async () => {
    const { user } = await openForm({
      areas: [{ ...PHASE_1, name: 'Maple Grove' }],
      lotsWithoutBlock: 1,
      guards: 0,
    });

    expect(screen.getByRole('radio', { name: /^Some blocks/ })).toBeChecked();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.getByText(/1 lot has no block in its name. A post for a block/)).toBeVisible();
    await user.click(button('Block 5A'));
    reaches('1 resident');
    await user.click(button('Post announcement'));
    expect(screen.getByRole('group', { name: 'Post this to 1 resident now?' })).toHaveTextContent(
      'For Block 5A.',
    );
  });

  it('offers only the blocks of lots that are in no phase', async () => {
    const loose = {
      areaId: null,
      name: null,
      residents: 2,
      blocks: [{ block: '1', residents: 2 }],
    };
    const { user } = await openForm({ ...choices, areas: [PHASE_2, loose] });

    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
    await user.click(button('Show the blocks of Lots in no phase'));
    await user.click(button('Block 1'));
    reaches('2 residents');
  });

  it('HOA without phases and blocks: has the two choices of before', async () => {
    stubBackend({
      'GET auth/me': signedInAsAdmin,
      [FACTS]: facts,
      [PLACES]: answer({
        areas: [{ areaId: null, name: null, residents: 112, blocks: [] }],
        lotsWithoutBlock: 80,
        guards: 4,
      }),
    });
    openApp('/announcements/new');

    expect(await screen.findByLabelText('Title')).toBeVisible();
    await waitFor(() => {
      expect(screen.getAllByRole('radio')).toHaveLength(2);
    });
    expect(third()).not.toBeInTheDocument();
    expect(screen.queryByText(/did not load/)).not.toBeInTheDocument();
  });

  it('Places do not load: says so, and the other two choices still work', async () => {
    const { sent, replies } = stubBackend({
      'GET auth/me': signedInAsAdmin,
      [FACTS]: facts,
      [PLACES]: refused(500, 'internal', 'Something went wrong.'),
      [SEND]: answer({ id: 4 }),
      'GET announcements/4': answer({ ...WATER, places: [], admin: ADMIN }),
    });
    const { user } = openApp('/announcements/new');

    expect(await screen.findByText(/Your phases and blocks did not load/)).toBeVisible();
    expect(third()).not.toBeInTheDocument();
    replies[PLACES] = answer(choices);
    await user.click(button('Load them again'));
    await waitFor(() => {
      expect(third()).toBeVisible();
    });
    expect(screen.queryByText(/did not load/)).not.toBeInTheDocument();

    await user.type(screen.getByLabelText('Title'), 'No water');
    await user.click(screen.getByRole('radio', { name: /Residents only/ }));
    await user.click(button('Post announcement'));
    await user.click(button('Post now'));
    await waitFor(() => {
      expect(sent[SEND]).toHaveLength(1);
    });
    // Places with another choice would be refused, so they are not sent.
    expect(sent[SEND]?.[0]).not.toHaveProperty('places');
    expect(sent[SEND]?.[0]).not.toHaveProperty('guardsSee');
  });

  it('Place that is not there: says so, and takes the new list', async () => {
    const message = 'A phase or block is not there any more. Choose again.';
    const { user, replies, sent } = await openForm();
    await user.click(button('Show the blocks of Phase 1'));
    await user.click(button('Block 5'));
    await user.click(button('Block 6'));
    replies[SEND] = refused(400, 'invalid_input', 'Check the form.', [
      { field: 'places', message },
    ]);
    replies[PLACES] = answer({
      ...choices,
      areas: [{ ...PHASE_1, blocks: [{ block: '6', residents: 4 }] }, PHASE_2],
    });

    await user.click(button('Post announcement'));
    await user.click(button('Post now'));

    expect(await screen.findByText(message)).toBeVisible();
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Block 5' })).not.toBeInTheDocument();
    });
    reaches('4 residents');
    replies[SEND] = answer({ id: 4 });
    await user.click(button('Post announcement'));
    await user.click(button('Post now'));
    await waitFor(() => {
      expect(sent[SEND]).toHaveLength(2);
    });
    expect(sent[SEND]?.[1]).toMatchObject({
      places: JSON.stringify([{ areaId: 11, block: '6' }]),
    });
  });
});

describe('a post for phases and blocks', () => {
  it('Who it is for: says it to a member, in the list and in the post', async () => {
    const many = ['Phase 1, Block 1', 'Phase 1, Block 2', 'Phase 1, Block 3', 'Phase 2', 'Phase 3'];
    stubBackend({
      'GET auth/me': signedIn,
      [SHOWING]: page([{ ...WATER, places: many }]),
      'GET announcements/4': answer({ ...WATER, places: many }),
    });
    const { user } = openApp('/announcements');

    const card = await screen.findByRole('link', { name: /No water on Saturday/ });
    expect(card).toHaveTextContent(
      'For Phase 1, Block 1; Phase 1, Block 2; Phase 1, Block 3 and 2 more',
    );
    await user.click(card);

    expect(await screen.findByRole('article')).toHaveTextContent(
      'For Phase 1, Block 1; Phase 1, Block 2; Phase 1, Block 3; Phase 2; Phase 3',
    );
  });

  it('names places the way people read them', () => {
    expect(placesText(['Phase 2'])).toBe('Phase 2');
    expect(plain(placesText(['Phase 1, Block 5', 'Phase 2']))).toBe('Phase 1, Block 5 and Phase 2');
    expect(placesText(['Phase 1', 'Phase 2', 'Phase 3'])).toBe('Phase 1; Phase 2; Phase 3');
    expect(shortPlacesText(['Phase 1', 'Phase 2', 'Phase 3', 'Phase 4'])).toBe(
      'Phase 1; Phase 2; Phase 3 and 1 more',
    );
    // A block keeps its number on the same line.
    expect(placesText(['Block 5'])).toBe('Block\u00A05');
  });

  it('Four residents: tells an admin that the group is too small for a count', async () => {
    const small = { ...WATER, admin: { ...ADMIN, seenBy: null } };
    stubBackend({
      'GET auth/me': signedInAsAdmin,
      [SHOWING]: page([small]),
      'GET announcements/4': answer(small),
    });
    const { user } = openApp('/announcements');

    const card = await screen.findByRole('link', { name: /No water on Saturday/ });
    expect(card).toHaveTextContent('Not counted: fewer than 5 residents live there.');
    await user.click(card);

    expect(await screen.findByText('Not counted')).toBeVisible();
    expect(screen.getByText(/Fewer than 5 residents live there/)).toBeVisible();
    expect(screen.queryByText(/\d+ of \d+/)).not.toBeInTheDocument();
  });

  it('Five residents, and Edit tries to change the places: shows both to an admin, without a field for them', async () => {
    stubBackend({
      'GET auth/me': signedInAsAdmin,
      [FACTS]: facts,
      'GET announcements/4': answer({ ...WATER, admin: { ...ADMIN, guardsSee: true } }),
    });
    const { user } = openApp('/announcements/4');

    expect(await screen.findByText('2 of 6')).toBeVisible();
    const about = screen.getByRole('heading', { name: 'About this post' }).parentElement;
    expect(about).toHaveTextContent(/Who sees it\s*Phase 1, Block 5 and Phase 2/);
    expect(about).toHaveTextContent(/Guards\s*See it/);
    await user.click(screen.getByRole('link', { name: 'Edit' }));

    expect(await screen.findByText(/cannot be changed/)).toBeVisible();
    expect(screen.getByText('See it')).toBeVisible();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  });

  it('Support view: shows the places and whether guards see it', async () => {
    stubBackend({
      'GET auth/me': signedInAsProductOwner,
      'GET hoas/1': answer({ name: 'Greenfield Village' }),
      'GET hoas/1/announcements?page=1': page([
        { ...WATER, admin: { ...ADMIN, guardsSee: true, seenBy: null } },
        { ...WATER, id: 5, admin: ADMIN },
      ]),
    });
    openApp('/hoas/1/support/announcements');

    const [withGuards, without] = await screen.findAllByRole('article');
    expect(withGuards).toHaveTextContent('For Phase 1, Block 5 and Phase 2');
    expect(within(withGuards ?? document.body).getByText('Guards too')).toBeVisible();
    expect(withGuards).toHaveTextContent('Not counted');
    expect(without).not.toHaveTextContent('Guards too');
  });
});
