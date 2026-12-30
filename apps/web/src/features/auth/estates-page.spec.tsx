import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  answer,
  done,
  openApp,
  refused,
  signedInAsProductOwner,
  stubBackend,
} from '../../test/open-app.tsx';

const ESTATES = 'GET estates?page=1&pageSize=100';
const VILLAGES = 'GET villages?page=1&pageSize=50';
const HOAS = 'GET hoas?pageSize=6&search=';
const NONE = answer({ items: [], total: 0 });

const GREENWOODS = { id: 1, name: 'Greenwoods Estate' };
const HOA_3A = { id: 3, name: 'WC-3A' };
const TREE_VILLAGES = [
  {
    id: 10,
    name: 'WC Village 3',
    estate: GREENWOODS,
    hoa: null,
    phases: [
      { id: 11, name: 'Phase 3A', hoa: HOA_3A },
      { id: 12, name: 'Phase 3B', hoa: null },
    ],
  },
  {
    id: 20,
    name: 'Maple Grove',
    estate: null,
    hoa: { id: 4, name: 'Maple HOA' },
    phases: [{ id: 21, name: 'Phase 1', hoa: null }],
  },
];
const TREE = {
  'GET auth/me': signedInAsProductOwner,
  [ESTATES]: answer({
    items: [
      { ...GREENWOODS, villageCount: 1, adminCount: 1, adminInvites: [] },
      { id: 2, name: 'Pinewoods Estate', villageCount: 0, adminCount: 0, adminInvites: [] },
    ],
    total: 2,
  }),
  [VILLAGES]: answer({ items: TREE_VILLAGES, total: 2 }),
};

/** The names of the cards, from the top. */
const cards = () =>
  screen.getAllByRole('heading', { level: 2 }).map(({ textContent }) => textContent);
const village = (id: number, name: string, estate: object | null) => ({
  id,
  name,
  estate,
  hoa: null,
  phases: [],
});
const oneOfMany = (id: number, estate: object) =>
  answer({ items: [village(id, 'Aspen', estate)], total: 51 });
const button = (name: string) => screen.getByRole('button', { name });
const findButton = (name: string) => screen.findByRole('button', { name });
/** What is open beside the folders. */
const opened = (name: string) => within(screen.getByRole('region', { name }));

describe('the estates and areas page', () => {
  it('shows each estate with its villages, who owns them and what still needs an HOA', async () => {
    stubBackend({
      ...TREE,
      [VILLAGES]: answer({
        items: [...TREE_VILLAGES, village(30, 'Cedar Park', null)],
        total: 3,
      }),
    });

    openApp('/estates');

    const greenwoods = within(
      await screen.findByRole('list', { name: 'Villages, Greenwoods Estate' }),
    );
    expect(greenwoods.getByRole('listitem')).toHaveTextContent(
      'WC Village 31 phase needs an HOA2 phases',
    );
    const [maple, cedar] = within(
      screen.getByRole('list', { name: 'Villages, no estate' }),
    ).getAllByRole('listitem');
    expect(maple).toHaveTextContent('Maple GroveMaple HOA1 phase');
    expect(cedar).toHaveTextContent('Cedar ParkNeeds an HOANo phases');
    // The row itself is all there is to press.
    expect(greenwoods.getAllByRole('button')).toHaveLength(1);
    expect(screen.getByRole('heading', { name: 'No estate' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Pinewoods Estate' })).toBeVisible();
    expect(screen.getByText('No villages yet.')).toBeVisible();
    expect(button('Add village to Pinewoods Estate')).toBeVisible();
    expect(screen.getByText('Press a village to see its HOA and its phases.')).toBeVisible();
  });

  it('opens a village with only what can be done with it', async () => {
    stubBackend({
      ...TREE,
      [VILLAGES]: answer({
        items: [...TREE_VILLAGES, village(30, 'Cedar Park', null)],
        total: 3,
      }),
    });
    const { user } = openApp('/estates');
    const names = (region: string) =>
      opened(region)
        .getAllByRole('button')
        .map((each) => each.getAttribute('aria-label') ?? each.textContent);

    // The HOA of the village owns its phases too, so there is nothing to press in them.
    await user.click(await findButton('Open Maple Grove'));
    expect(opened('Maple Grove').getByText('Maple HOA')).toBeVisible();
    expect(opened('Maple Grove').getByText('Phase 1')).toBeVisible();
    expect(names('Maple Grove')).toEqual([
      'Add phase to Maple Grove',
      'Unlink HOA, Maple Grove',
      'Close',
    ]);
    // One of its phases is linked, so it can't go to an HOA as a whole.
    await user.click(button('Open WC Village 3'));
    expect(screen.queryByRole('region', { name: 'Maple Grove' })).not.toBeInTheDocument();
    expect(opened('WC Village 3').getByText('Linked by phase')).toBeVisible();
    expect(names('WC Village 3')).toEqual([
      'Phase 3A WC-3A',
      'Phase 3B No HOA',
      'Add phase to WC Village 3',
      'Close',
    ]);
    await user.click(button('Open Cedar Park'));
    expect(names('Cedar Park')).toEqual([
      'Link HOA, Cedar Park',
      'Add phase to Cedar Park',
      'Delete Cedar Park',
      'Close',
    ]);
    // A form takes the place of the actions.
    await user.click(button('Add phase to Cedar Park'));
    expect(names('Cedar Park')).toEqual(['Create phase', 'Cancel', 'Close']);
  });

  it('opens a phase in the same place, with a way back to its village', async () => {
    stubBackend(TREE);
    const { user } = openApp('/estates');

    await user.click(await findButton('Open WC Village 3'));
    await user.click(button('Phase 3B No HOA'));
    expect(opened('Phase 3B of WC Village 3').getByText('No HOA yet')).toBeVisible();
    expect(button('Delete Phase 3B of WC Village 3')).toBeVisible();
    await user.click(button('Back to WC Village 3'));

    expect(screen.getByRole('region', { name: 'WC Village 3' })).toHaveFocus();
  });

  it('goes back to the row of a village that is closed', async () => {
    stubBackend(TREE);
    const { user } = openApp('/estates');

    for (const close of [() => user.keyboard('{Escape}'), () => user.click(button('Close'))]) {
      await user.click(await findButton('Open Maple Grove'));
      expect(screen.getByRole('region', { name: 'Maple Grove' })).toHaveFocus();
      expect(button('Open Maple Grove')).toHaveAttribute('aria-expanded', 'true');
      await close();
      expect(screen.queryByRole('region', { name: 'Maple Grove' })).not.toBeInTheDocument();
      expect(button('Open Maple Grove')).toHaveFocus();
    }
  });

  it('creates the first estate', async () => {
    const { sent, replies } = stubBackend({
      ...TREE,
      [ESTATES]: NONE,
      [VILLAGES]: NONE,
      'POST estates': done,
    });
    const { user } = openApp('/estates');
    expect(
      await screen.findByText(/^There are no estates or villages yet\. Start with a village\./),
    ).toBeVisible();

    await user.click(button('New estate'));
    replies[ESTATES] = TREE[ESTATES];
    await user.type(screen.getByLabelText('Estate name'), 'Pinewoods Estate');
    await user.click(button('Create estate'));

    expect(await screen.findByRole('heading', { name: 'Pinewoods Estate' })).toBeVisible();
    expect(screen.queryByLabelText('Estate name')).not.toBeInTheDocument();
    expect(sent['POST estates']).toEqual([{ name: 'Pinewoods Estate' }]);
    expect(screen.getByRole('status')).toHaveTextContent('Pinewoods Estate is created.');
  });

  it('keeps every card in its place when an estate gets its first village', async () => {
    const aspen = { id: 3, name: 'Aspen Estate' };
    const empty = { villageCount: 0, adminCount: 0, adminInvites: [] };
    const [greenwoods, pinewoods] = [
      { ...GREENWOODS, ...empty, villageCount: 1 },
      { id: 2, name: 'Pinewoods Estate', ...empty },
    ];
    const before = [village(10, 'WC Village 3', GREENWOODS), village(20, 'Maple Grove', null)];
    const { replies } = stubBackend({
      ...TREE,
      [ESTATES]: answer({ items: [{ ...aspen, ...empty }, greenwoods, pinewoods], total: 3 }),
      [VILLAGES]: answer({ items: before, total: 2 }),
      'POST villages': done,
    });
    const { user } = openApp('/estates');
    const order = ['Aspen Estate', 'Greenwoods Estate', 'Pinewoods Estate', 'No estate'];
    await screen.findByRole('heading', { name: 'No estate' });
    expect(cards()).toEqual(order);

    await user.click(button('Add village to Aspen Estate'));
    await user.type(screen.getByLabelText('Village name'), 'Riverside');
    replies[ESTATES] = answer({
      items: [{ ...aspen, ...empty, villageCount: 1 }, greenwoods, pinewoods],
      total: 3,
    });
    replies[VILLAGES] = answer({ items: [village(30, 'Riverside', aspen), ...before], total: 3 });
    await user.click(button('Create village'));

    expect(await screen.findByRole('list', { name: 'Villages, Aspen Estate' })).toBeVisible();
    expect(cards()).toEqual(order);
  });

  it('deletes only what nobody uses, after asking', async () => {
    const empty = { villageCount: 0, adminCount: 0, adminInvites: [] };
    const pinewoods = { id: 2, name: 'Pinewoods Estate' };
    const { sent, replies } = stubBackend({
      ...TREE,
      [ESTATES]: answer({
        items: [
          { ...GREENWOODS, ...empty, villageCount: 1 },
          { ...pinewoods, ...empty },
        ],
        total: 2,
      }),
      [VILLAGES]: answer({
        items: [
          { ...village(10, 'Aspen', GREENWOODS), hoa: { id: 1, name: 'Aspen HOA' } },
          village(20, 'Maple Grove', null),
        ],
        total: 2,
      }),
      'DELETE areas/20': refused(409, 'in_use', 'This village has lots.'),
      'DELETE estates/2': done,
    });
    const { user } = openApp('/estates');
    await user.click(await findButton('Open Aspen'));
    expect(screen.queryByRole('button', { name: 'Delete Aspen' })).not.toBeInTheDocument();
    await user.click(button('Open Maple Grove'));
    await user.click(button('Delete Maple Grove'));
    expect(
      screen.queryByRole('button', { name: 'Delete Greenwoods Estate' }),
    ).not.toBeInTheDocument();
    expect(sent['DELETE areas/20']).toBeUndefined();
    await user.click(button('Delete'));
    expect(await screen.findByRole('alert')).toHaveTextContent('This village has lots.');
    await user.click(button('Cancel'));

    await user.keyboard('{Escape}');
    await user.click(button('Delete Pinewoods Estate'));
    replies[ESTATES] = answer({
      items: [{ ...GREENWOODS, ...empty, villageCount: 1 }],
      total: 1,
    });
    await user.click(button('Delete'));

    expect(await screen.findByRole('status')).toHaveTextContent('Pinewoods Estate is deleted.');
    await waitFor(() => {
      expect(cards()).toEqual(['Greenwoods Estate', 'No estate']);
    });
  });

  it('closes the open village once it is deleted', async () => {
    const cedar = village(30, 'Cedar Park', null);
    const { replies } = stubBackend({
      ...TREE,
      [VILLAGES]: answer({ items: [...TREE_VILLAGES, cedar], total: 3 }),
      'DELETE areas/30': done,
    });
    const { user } = openApp('/estates');
    await user.click(await findButton('Open Cedar Park'));
    await user.click(button('Delete Cedar Park'));
    replies[VILLAGES] = TREE[VILLAGES];
    await user.click(button('Delete'));

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Open Cedar Park' })).not.toBeInTheDocument();
    });
    expect(screen.queryByRole('region', { name: 'Cedar Park' })).not.toBeInTheDocument();
  });

  it('shows an estate without villages once when the list has two pages', async () => {
    const empty = { villageCount: 0, adminCount: 0, adminInvites: [] };
    const birch = { id: 5, name: 'Birch Estate' };
    stubBackend({
      ...TREE,
      [ESTATES]: answer({
        items: [
          { ...birch, ...empty, villageCount: 50 },
          { id: 6, name: 'Cedar Estate', ...empty },
          { ...GREENWOODS, ...empty, villageCount: 1 },
          { id: 7, name: 'Pinewoods Estate', ...empty },
        ],
        total: 4,
      }),
      [VILLAGES]: oneOfMany(10, birch),
      'GET villages?page=2&pageSize=50': oneOfMany(11, GREENWOODS),
    });
    const { user } = openApp('/estates');
    expect(await screen.findByText('Page 1 of 2')).toBeVisible();
    expect(cards()).toEqual(['Birch Estate']);

    await user.click(button('Next'));

    await screen.findByRole('heading', { name: 'Greenwoods Estate' });
    expect(cards()).toEqual(['Cedar Estate', 'Greenwoods Estate', 'Pinewoods Estate']);
  });

  it('creates villages with and without an estate, and a phase', async () => {
    const { sent } = stubBackend({
      ...TREE,
      'POST villages': done,
      'POST villages/20/phases': done,
    });
    const { user } = openApp('/estates');

    await user.click(
      await screen.findByRole('button', { name: 'Add village to Pinewoods Estate' }),
    );
    await user.type(screen.getByLabelText('Village name'), 'Aspen');
    await user.click(button('Create village'));
    await waitFor(() => {
      expect(screen.queryByLabelText('Village name')).not.toBeInTheDocument();
    });
    await user.click(button('New village'));
    await user.selectOptions(screen.getByLabelText('Estate'), 'Greenwoods Estate');
    await user.selectOptions(screen.getByLabelText('Estate'), 'No estate');
    await user.type(screen.getByLabelText('Village name'), 'Woodcrest{Enter}');
    await waitFor(() => {
      expect(screen.queryByLabelText('Village name')).not.toBeInTheDocument();
    });
    await user.click(button('Open Maple Grove'));
    await user.click(button('Add phase to Maple Grove'));
    await user.type(screen.getByLabelText('Phase name'), 'Phase 2{Enter}');

    await waitFor(() => {
      expect(sent['POST villages/20/phases']).toEqual([{ name: 'Phase 2' }]);
    });
    expect(sent['POST villages']).toEqual([
      { name: 'Aspen', estateId: 2 },
      { name: 'Woodcrest', estateId: null },
    ]);
  });

  it('links an HOA, and says so when the area already belongs to one', async () => {
    const { sent, replies } = stubBackend({
      ...TREE,
      [HOAS]: answer({ items: [{ id: 8, name: 'WC-3B', adminCount: 1 }], total: 1 }),
      'PUT areas/12/hoa': refused(
        409,
        'area_owned',
        'This area already belongs to an HOA. Unlink it there first.',
      ),
    });
    const { user } = openApp('/estates');

    await user.click(await findButton('Open WC Village 3'));
    await user.click(button('Phase 3B No HOA'));
    await user.click(button('Link HOA, Phase 3B'));
    await user.click(await screen.findByLabelText('WC-3B'));
    await user.click(button('Link HOA'));
    expect(await screen.findByRole('alert')).toHaveTextContent('already belongs to an HOA');

    replies['PUT areas/12/hoa'] = done;
    replies[VILLAGES] = answer({
      items: [
        {
          ...village(10, 'WC Village 3', GREENWOODS),
          phases: [
            { id: 11, name: 'Phase 3A', hoa: HOA_3A },
            { id: 12, name: 'Phase 3B', hoa: { id: 8, name: 'WC-3B' } },
          ],
        },
      ],
      total: 1,
    });
    await user.click(button('Link HOA'));

    await waitFor(() => {
      expect(screen.queryByLabelText('Find the HOA')).not.toBeInTheDocument();
    });
    expect(sent['PUT areas/12/hoa']).toEqual([{ hoaId: 8 }, { hoaId: 8 }]);
    expect(opened('Phase 3B of WC Village 3').getByText('WC-3B')).toBeVisible();
    expect(screen.getByRole('list', { name: 'Villages, Greenwoods Estate' })).toHaveTextContent(
      'Linked by phase',
    );
  });

  it('asks before it unlinks an HOA', async () => {
    const { sent } = stubBackend({ ...TREE, 'DELETE areas/11/hoa': done });
    const { user } = openApp('/estates');

    await user.click(await findButton('Open WC Village 3'));
    await user.click(button('Phase 3A WC-3A'));
    await user.click(button('Unlink HOA, Phase 3A'));
    expect(screen.getByRole('group', { name: /Unlink WC-3A from Phase 3A\?/ })).toBeVisible();
    expect(sent).not.toHaveProperty(['DELETE areas/11/hoa']);
    await user.click(button('Unlink'));

    await waitFor(() => {
      expect(sent).toHaveProperty(['DELETE areas/11/hoa']);
    });
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Unlink' })).not.toBeInTheDocument();
    });
  });

  it('invites the first Estate Admin, and then shows the invite', async () => {
    const { sent, replies } = stubBackend({
      ...TREE,
      'POST estates/2/admin-invites': refused(
        503,
        'email_not_sent',
        'The email could not be sent.',
      ),
    });
    const { user } = openApp('/estates');
    expect(await screen.findByText('1 Estate Admin')).toBeVisible();
    expect(screen.getByText('No Estate Admin yet')).toBeVisible();

    await user.click(button('Invite an Estate Admin to Pinewoods Estate'));
    await user.type(screen.getByLabelText('Email'), 'rosa.garcia@hoa-hub.test');
    await user.click(button('Send invite'));
    expect(await screen.findByText('The email could not be sent.')).toBeVisible();

    replies['POST estates/2/admin-invites'] = done;
    const invite = {
      id: 9,
      email: 'rosa.garcia@hoa-hub.test',
      role: 'estate_admin',
      expiresAt: '2027-01-04T00:00:00.000Z',
      expired: false,
      emailSent: true,
    };
    replies[ESTATES] = answer({
      items: [
        { id: 2, name: 'Pinewoods Estate', villageCount: 0, adminCount: 0, adminInvites: [invite] },
      ],
      total: 1,
    });
    await user.click(button('Send invite'));

    expect(await screen.findByRole('list', { name: 'Open invites' })).toHaveTextContent(
      'rosa.garcia@hoa-hub.test',
    );
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument();
    expect(sent['POST estates/2/admin-invites']).toHaveLength(2);
  });
});
