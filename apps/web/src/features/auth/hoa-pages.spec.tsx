import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  answer,
  done,
  notSignedIn,
  openApp,
  refused,
  signedIn,
  signedInAsAdmin,
  signedInAsGuard,
  signedInAsProductOwner,
  stubBackend,
} from '../../test/open-app.tsx';

const EMAIL = 'pedro.cruz@hoa-hub.test';
const HOAS = 'GET hoas?page=1&pageSize=50';
const INVITES = 'GET invites?page=1&pageSize=50';
const STAFF = 'GET members?page=1&pageSize=50&group=guards_and_admins';
const GATES = 'GET gates?page=1&pageSize=50';
const LOTS = 'GET lots?page=1&pageSize=50&search=';
const PLACES = 'GET lots/areas?pageSize=100';
const NONE = answer({ items: [], total: 0 });

const OPEN_INVITE = {
  id: 7,
  email: EMAIL,
  role: 'security',
  expiresAt: '2027-01-04T12:00:00.000Z',
  expired: false,
  emailSent: true,
};
const TWO_LOTS = answer({
  items: [
    { id: 1, name: 'Lot 2', area: null },
    { id: 2, name: 'Lot 14', area: { id: 5, name: 'Maple Grove, Phase 1' } },
  ],
  total: 2,
});

const heading = (name: string) => screen.findByRole('heading', { level: 1, name });
const button = (name: string) => screen.getByRole('button', { name });
const inDrawer = (drawer: string, name: string) =>
  within(screen.getByRole('region', { name: drawer })).getByRole('button', { name });

describe('the first page after signing in', () => {
  it.each([
    ['a Product Owner', signedInAsProductOwner, '/estates'],
    ['an HOA Admin', signedInAsAdmin, '/requests'],
    ['a member', signedIn, '/bills'],
    ['a guard', signedInAsGuard, '/gate'],
  ])('fits %s', async (_, me, first) => {
    stubBackend({ 'GET auth/me': me, [HOAS]: NONE, [LOTS]: NONE, [PLACES]: NONE });

    const { address } = openApp('/');

    await waitFor(() => {
      expect(address()).toBe(first);
    });
    expect(await screen.findByRole('heading', { level: 1 })).toBeVisible();
  });

  it.each([
    '/hoas',
    '/hoas/new',
    '/estates',
    '/hoas/1',
    '/hoas/1/support',
    '/lots',
    '/guards-and-admins',
    '/requests',
    '/members',
    '/audit-trail',
    '/gate',
    '/dues',
    '/dues/lots/1',
  ])('sends a member away from %s', async (page) => {
    const { sent } = stubBackend({ 'GET auth/me': signedIn });

    const { address } = openApp(page);

    expect(await heading('Bills')).toBeVisible();
    expect(address()).toBe('/bills');
    // The page asks for its data just after it is drawn.
    await waitFor(() => {
      expect(Object.keys(sent).toSorted()).toEqual([
        'GET announcements/new-count',
        // For the initials at the top.
        'GET auth/account',
        'GET auth/me',
        'GET bills/own?page=1&pageSize=50',
        'GET notifications/new-count',
      ]);
    });
  });

  it('goes to the sign-in page when the session ends while a page is open', async () => {
    const { replies } = stubBackend({
      'GET auth/me': signedInAsAdmin,
      [LOTS]: TWO_LOTS,
      [PLACES]: NONE,
    });
    const { user } = openApp('/lots');
    await user.click(await screen.findByRole('button', { name: 'Add lot' }));
    await user.type(screen.getByLabelText('Lot name'), 'Lot 3');

    replies['GET auth/me'] = notSignedIn;
    replies['POST lots'] = notSignedIn;
    await user.click(inDrawer('Add a lot', 'Add lot'));

    expect(await heading('Welcome home Sign in to your village')).toBeVisible();
  });
});

describe('the pages of a Product Owner', () => {
  it('creates an HOA and shows its join link and the invite that went out', async () => {
    const { sent } = stubBackend({
      'GET auth/me': signedInAsProductOwner,
      [HOAS]: NONE,
      'GET areas/free?pageSize=6&search=': answer({
        items: [{ id: 5, name: 'Maple Grove, Phase 1', estateName: 'Greenwoods Estate' }],
        total: 1,
      }),
      'POST hoas': answer({ id: 3, emailSent: true }),
      'GET hoas/3': answer({
        id: 3,
        name: 'Greenfield Homes',
        createdAt: '2026-12-28T00:00:00.000Z',
        adminCount: 0,
        joinLink: 'https://hoa-hub.test/join/abc123',
        features: ['dues', 'gate_passes', 'map'],
        areas: [{ id: 5, name: 'Maple Grove, Phase 1', estateName: 'Greenwoods Estate' }],
        adminInvites: [{ ...OPEN_INVITE, role: 'hoa_admin' }],
      }),
    });
    const { user } = openApp('/hoas');
    expect(await screen.findByText(/^There are no HOAs yet\./)).toBeVisible();

    await user.click(screen.getByRole('link', { name: 'Create HOA' }));
    await user.type(await screen.findByLabelText('HOA name'), 'Greenfield Homes');
    await user.click(button('Next'));
    await user.click(await screen.findByLabelText('Greenwoods Estate › Maple Grove, Phase 1'));
    await user.click(button('Next'));
    await user.type(screen.getByLabelText('Email of the first HOA Admin'), EMAIL);
    await user.click(button('Create HOA and send invite'));

    expect(await screen.findByRole('region', { name: 'Greenfield Homes' })).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent(
      `Greenfield Homes is created. We sent an invite to ${EMAIL}.`,
    );
    await user.click(button('Close this message'));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(sent['POST hoas']).toEqual([{ name: 'Greenfield Homes', adminEmail: EMAIL, areaId: 5 }]);
    const invites = within(screen.getByRole('list', { name: 'Open invites' }));
    expect(invites.getByText('Invited')).toBeVisible();
    await user.click(button('Join link'));
    expect(screen.getByText('https://hoa-hub.test/join/abc123')).toBeVisible();
    await user.click(button('Back'));
    await user.click(button('Areas it owns'));
    expect(screen.getByRole('list', { name: 'Areas it owns' })).toHaveTextContent(
      'Greenwoods Estate › Maple Grove, Phase 1',
    );
  });

  it('says that a village comes first when there is none to pick', async () => {
    const { sent } = stubBackend({
      'GET auth/me': signedInAsProductOwner,
      'GET areas/free?pageSize=6&search=': NONE,
    });
    const { user } = openApp('/hoas/new');
    await user.type(await screen.findByLabelText('HOA name'), 'Greenfield Homes');
    await user.click(button('Next'));
    expect(await screen.findByText(/Create a village first/)).toBeVisible();

    await user.click(button('Next'));

    expect(await screen.findByText('Pick a village or a phase.')).toBeVisible();
    expect(sent).not.toHaveProperty(['POST hoas']);
    // What was typed is still there.
    await user.click(button('Back'));
    expect(screen.getByLabelText('HOA name')).toHaveValue('Greenfield Homes');
  });

  it('stays on the first step until the HOA has a name', async () => {
    stubBackend({
      'GET auth/me': signedInAsProductOwner,
      'GET areas/free?pageSize=6&search=': NONE,
    });
    const { user } = openApp('/hoas/new');

    await user.click(await screen.findByRole('button', { name: 'Next' }));

    expect(screen.getByLabelText('HOA name')).toHaveAccessibleDescription(
      /^Enter the name of the HOA\./,
    );
    expect(screen.getByLabelText('HOA name')).toHaveFocus();
    expect(screen.getByText('Step 1 of 3')).toBeVisible();
  });

  it('goes back to the step that the backend has a problem with', async () => {
    stubBackend({
      'GET auth/me': signedInAsProductOwner,
      'GET areas/free?pageSize=6&search=': answer({
        items: [{ id: 5, name: 'Maple Grove, Phase 1', estateName: 'Greenwoods Estate' }],
        total: 1,
      }),
      'POST hoas': refused(400, 'invalid_input', 'Check the details and try again.', [
        { field: 'adminEmail', message: 'Enter an email address.' },
        { field: 'name', message: 'An HOA with this name exists.' },
      ]),
    });
    const { user } = openApp('/hoas/new');
    await user.type(await screen.findByLabelText('HOA name'), 'Greenfield Homes');
    await user.click(button('Next'));
    await user.click(await screen.findByLabelText('Greenwoods Estate › Maple Grove, Phase 1'));
    await user.click(button('Next'));
    await user.click(button('Create HOA and send invite'));

    expect(await screen.findByText('An HOA with this name exists.')).toBeVisible();
    expect(screen.getByText('Step 1 of 3')).toBeVisible();
    expect(screen.getByLabelText('HOA name')).toHaveValue('Greenfield Homes');
  });

  it('deletes an HOA that nobody joined, and goes back to the list', async () => {
    const { sent } = stubBackend({
      'GET auth/me': signedInAsProductOwner,
      'GET hoas/3': answer({
        id: 3,
        name: 'Greenfield Homes',
        createdAt: '2026-12-28T00:00:00.000Z',
        adminCount: 0,
        joinLink: 'https://hoa-hub.test/join/abc123',
        features: ['dues', 'gate_passes', 'map'],
        areas: [],
        adminInvites: [],
      }),
      [HOAS]: NONE,
      'DELETE hoas/3': done,
    });
    const { user } = openApp('/hoas/3');

    await user.click(await screen.findByRole('button', { name: 'Delete Greenfield Homes' }));
    expect(screen.getByText(/Delete Greenfield Homes\?/)).toBeVisible();
    await user.click(button('Delete'));

    expect(await heading('HOAs')).toBeVisible();
    expect(await screen.findByText(/Greenfield Homes is deleted\./)).toBeVisible();
    expect(sent['DELETE hoas/3']).toHaveLength(1);
  });

  it('leads to the support view, which says who the HOA Admins are', async () => {
    const details = {
      id: 3,
      name: 'Greenfield Homes',
      createdAt: '2026-12-28T00:00:00.000Z',
      adminCount: 1,
      joinLink: 'https://hoa-hub.test/join/abc123',
      features: ['dues', 'gate_passes', 'map'],
      areas: [],
      adminInvites: [],
    };
    stubBackend({
      'GET auth/me': signedInAsProductOwner,
      [HOAS]: NONE,
      'GET hoas/3': answer(details),
    });
    openApp('/hoas/3');

    expect(await screen.findByText('1 HOA Admin')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Support view' })).toHaveAttribute(
      'href',
      '/hoas/3/support',
    );
    // Someone has joined, so it cannot be deleted.
    expect(screen.queryByText('Delete this HOA')).not.toBeInTheDocument();
  });

  it('shows an invite whose email failed, and sends it again', async () => {
    const details = {
      id: 3,
      name: 'Greenfield Homes',
      createdAt: '2026-12-28T00:00:00.000Z',
      adminCount: 0,
      joinLink: 'https://hoa-hub.test/join/abc123',
      features: ['dues', 'gate_passes', 'map'],
      areas: [],
    };
    const { sent, replies } = stubBackend({
      'GET auth/me': signedInAsProductOwner,
      [HOAS]: NONE,
      'GET hoas/3': answer({ ...details, adminInvites: [{ ...OPEN_INVITE, emailSent: false }] }),
      'POST hoas/3/admin-invites': done,
    });
    const { user } = openApp('/hoas/3');
    expect(await screen.findByText('Not sent')).toBeVisible();

    replies['GET hoas/3'] = answer({ ...details, adminInvites: [OPEN_INVITE] });
    await user.click(button('Send again'));

    expect(await screen.findByRole('status')).toHaveTextContent(`a new invite to ${EMAIL}`);
    expect(await screen.findByText('Invited')).toBeVisible();
    expect(sent['POST hoas/3/admin-invites']).toEqual([{ email: EMAIL }]);
  });

  it('moves through a long list of HOAs', async () => {
    stubBackend({
      'GET auth/me': signedInAsProductOwner,
      [HOAS]: answer({
        items: [{ id: 1, name: 'Greenfield', adminCount: 1, estates: ['Greenwoods Estate'] }],
        total: 51,
      }),
      'GET hoas?page=2&pageSize=50': answer({
        items: [{ id: 51, name: 'Riverside', adminCount: 0, estates: [] }],
        total: 51,
      }),
    });
    const { user } = openApp('/hoas');
    expect(await screen.findByText('Page 1 of 2')).toBeVisible();
    expect(screen.getByRole('list', { name: 'HOAs' })).toHaveTextContent('Greenwoods Estate');

    await user.click(button('Next'));

    expect(await screen.findByText('Riverside')).toBeVisible();
    const list = screen.getByRole('list', { name: 'HOAs' });
    expect(list).toHaveTextContent('No estate');
    expect(list).toHaveTextContent('No HOA Admin yet');
    expect(screen.queryByText('Greenfield')).not.toBeInTheDocument();
  });

  it('opens an HOA beside the list, and invites an admin from there', async () => {
    const { sent } = stubBackend({
      'GET auth/me': signedInAsProductOwner,
      [HOAS]: answer({
        items: [{ id: 3, name: 'Greenfield Homes', adminCount: 1, estates: [] }],
        total: 1,
      }),
      'GET hoas/3': answer({
        id: 3,
        name: 'Greenfield Homes',
        createdAt: '2026-12-28T00:00:00.000Z',
        adminCount: 1,
        joinLink: 'https://hoa-hub.test/join/abc123',
        features: ['dues', 'gate_passes', 'map'],
        areas: [],
        adminInvites: [],
      }),
      'POST hoas/3/admin-invites': done,
    });
    const { user, address } = openApp('/hoas');

    await user.click(await screen.findByRole('button', { name: 'Open Greenfield Homes' }));
    expect(address()).toBe('/hoas/3');
    await user.click(await screen.findByRole('button', { name: 'Invite an HOA Admin' }));
    await user.type(screen.getByLabelText('Email'), EMAIL);
    await user.click(button('Send invite'));

    expect(await screen.findByText(`We sent an invite to ${EMAIL}.`)).toBeVisible();
    expect(sent['POST hoas/3/admin-invites']).toEqual([{ email: EMAIL }]);
    await user.keyboard('{Escape}');
    expect(address()).toBe('/hoas');
    expect(button('Open Greenfield Homes')).toHaveFocus();
  });

  it('says so when an HOA does not exist', async () => {
    stubBackend({
      'GET auth/me': signedInAsProductOwner,
      [HOAS]: NONE,
      'GET hoas/9': refused(404, 'not_found', 'Not found.'),
    });

    openApp('/hoas/9');

    expect(await screen.findByRole('alert')).toHaveTextContent('It may have been removed');
    // The answer would be the same.
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });
});

describe('the invites of guards and admins', () => {
  const asAdmin = { 'GET auth/me': signedInAsAdmin, [STAFF]: NONE, [GATES]: NONE };
  const ADDRESS = '/guards-and-admins/invites';

  it('invites a guard and lists the invite', async () => {
    const { sent, replies } = stubBackend({ ...asAdmin, [INVITES]: NONE, 'POST invites': done });
    const { user } = openApp(ADDRESS);
    expect(await screen.findByText('No open invites.')).toBeVisible();

    replies[INVITES] = answer({ items: [OPEN_INVITE], total: 1 });
    await user.click(button('Invite'));
    await user.type(screen.getByLabelText('Email'), EMAIL);
    await user.click(button('Send invite'));

    expect(await screen.findByRole('status')).toHaveTextContent(`We sent an invite to ${EMAIL}`);
    expect(await screen.findByText(/Security · expires Jan 4/)).toBeVisible();
    // On the tab, for whoever is on another one.
    expect(screen.getByRole('link', { name: 'Invites 1' })).toBeVisible();
    expect(sent['POST invites']).toEqual([{ email: EMAIL, role: 'security' }]);
  });

  it('can invite another HOA Admin, also from the list of people', async () => {
    const { sent } = stubBackend({ ...asAdmin, [INVITES]: NONE, 'POST invites': done });
    const { user } = openApp('/guards-and-admins/people');

    await user.click(await screen.findByRole('button', { name: 'Invite' }));
    await user.type(screen.getByLabelText('Email'), EMAIL);
    await user.click(screen.getByRole('radio', { name: 'HOA Admin' }));
    await user.click(button('Send invite'));

    await waitFor(() => {
      expect(sent['POST invites']).toEqual([{ email: EMAIL, role: 'hoa_admin' }]);
    });
  });

  it('says so when the email could not be sent, and still lists the invite', async () => {
    const { replies } = stubBackend({
      ...asAdmin,
      [INVITES]: NONE,
      'POST invites': refused(
        503,
        'email_not_sent',
        'The email could not be sent. Try again in a few minutes.',
      ),
    });
    const { user } = openApp(ADDRESS);
    await user.click(await screen.findByRole('button', { name: 'Invite' }));
    await user.type(screen.getByLabelText('Email'), EMAIL);

    replies[INVITES] = answer({ items: [{ ...OPEN_INVITE, emailSent: false }], total: 1 });
    await user.click(button('Send invite'));

    expect(await screen.findByRole('alert')).toHaveTextContent('could not be sent');
    expect(await screen.findByText('Not sent')).toBeVisible();
  });

  it('marks an expired invite, and sends it again', async () => {
    const { sent, replies } = stubBackend({
      ...asAdmin,
      [INVITES]: answer({ items: [{ ...OPEN_INVITE, expired: true }], total: 1 }),
      'POST invites': done,
    });
    const { user } = openApp(ADDRESS);
    expect(await screen.findByText('Expired')).toBeVisible();
    // The tab says how many are open.
    expect(screen.getByRole('link', { name: /^Invites\W*1/ })).toBeVisible();

    await user.click(button(`Open the invite of ${EMAIL}`));
    // A new invite, for the same person.
    replies[INVITES] = answer({ items: [{ ...OPEN_INVITE, id: 8 }], total: 1 });
    await user.click(button('Send again'));

    expect(await screen.findByRole('status')).toHaveTextContent('The older link no longer works.');
    expect(await screen.findByText('Invited')).toBeVisible();
    expect(sent['POST invites']).toEqual([{ email: EMAIL, role: 'security' }]);
  });
});

describe('the lots page', () => {
  it('says what it means to have no lots', async () => {
    stubBackend({ 'GET auth/me': signedInAsAdmin, [LOTS]: NONE, [PLACES]: NONE });

    openApp('/lots');

    expect(await screen.findByText(/Residents cannot sign up until you add some/)).toBeVisible();
  });

  it('adds a lot and clears the field for the next one', async () => {
    const { sent, replies } = stubBackend({
      'GET auth/me': signedInAsAdmin,
      [LOTS]: NONE,
      [PLACES]: NONE,
      'POST lots': answer({ id: 1, name: 'Lot 2', area: null }),
    });
    const { user } = openApp('/lots');
    await user.click(await screen.findByRole('button', { name: 'Add lot' }));
    const field = screen.getByLabelText('Lot name');

    replies[LOTS] = TWO_LOTS;
    await user.type(field, 'Lot 2{Enter}');

    expect(await screen.findByRole('status')).toHaveTextContent('Lot 2 is on the list.');
    expect(await screen.findByRole('button', { name: 'Open Lot 14' })).toBeVisible();
    expect(field).toHaveValue('');
    expect(sent['POST lots']).toEqual([{ name: 'Lot 2' }]);
  });

  it('shows a name that is taken beside the field, and keeps what was typed', async () => {
    stubBackend({
      'GET auth/me': signedInAsAdmin,
      [LOTS]: TWO_LOTS,
      [PLACES]: NONE,
      'POST lots': refused(400, 'invalid_input', 'Check the details and try again.', [
        { field: 'name', message: 'Your HOA already has a lot with this name.' },
      ]),
    });
    const { user } = openApp('/lots');

    await user.click(await screen.findByRole('button', { name: 'Add lot' }));
    await user.type(screen.getByLabelText('Lot name'), 'Lot 2{Enter}');

    expect(await screen.findByText(/already has a lot with this name/)).toBeVisible();
    expect(screen.getByLabelText('Lot name')).toHaveValue('Lot 2');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('has one group for a village without phases, with the whole name of a lot that has no number', async () => {
    const village = { id: 5, name: 'Maple Grove' };
    stubBackend({
      'GET auth/me': signedInAsAdmin,
      [PLACES]: answer({ items: [village], total: 1 }),
      [LOTS]: answer({
        items: [
          { id: 1, name: 'Corner lot', area: village },
          { id: 2, name: 'Lot 14', area: village },
        ],
        total: 2,
      }),
    });

    openApp('/lots');

    const lots = await screen.findByRole('list', { name: 'Lots, Maple Grove' });
    expect(within(lots).getAllByRole('button')).toHaveLength(2);
    expect(within(lots).getByText('Corner lot')).toBeVisible();
    expect(screen.queryByText('Needs a phase')).not.toBeInTheDocument();
  });

  it('searches once typing stops', async () => {
    const { sent } = stubBackend({
      'GET auth/me': signedInAsAdmin,
      [LOTS]: TWO_LOTS,
      [PLACES]: NONE,
      [`${LOTS}14`]: answer({ items: [{ id: 2, name: 'Lot 14', area: null }], total: 1 }),
    });
    const { user } = openApp('/lots');
    expect(await screen.findByRole('button', { name: 'Open Lot 2' })).toBeVisible();

    await user.type(screen.getByLabelText('Search lots'), '14');

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Open Lot 2' })).not.toBeInTheDocument();
    });
    expect(button('Open Lot 14')).toBeVisible();
    expect(sent).not.toHaveProperty([`${LOTS}1`]);
  });

  it('renames a lot', async () => {
    const { sent } = stubBackend({
      'GET auth/me': signedInAsAdmin,
      [LOTS]: TWO_LOTS,
      [PLACES]: NONE,
      'PATCH lots/2': done,
    });
    const { user } = openApp('/lots');

    await user.click(await screen.findByRole('button', { name: 'Open Lot 14' }));
    const field = screen.getByDisplayValue('Lot 14');
    await user.clear(field);
    await user.type(field, 'Phase 2, Lot 14');
    await user.click(button('Save'));

    expect(await screen.findByText('Phase 2, Lot 14 is saved.')).toBeVisible();
    expect(screen.queryByLabelText('Lot name')).not.toBeInTheDocument();
    expect(button('Open Lot 14')).toHaveFocus();
    expect(sent['PATCH lots/2']).toEqual([{ name: 'Phase 2, Lot 14', areaId: 5 }]);
  });

  it('asks for the phase when there is more than one, and marks the lots without one', async () => {
    const places = [
      { id: 5, name: 'Maple Grove, Phase 1' },
      { id: 6, name: 'Maple Grove, Phase 2' },
    ];
    const { sent, replies } = stubBackend({
      'GET auth/me': signedInAsAdmin,
      [LOTS]: TWO_LOTS,
      [PLACES]: answer({ items: places, total: 2 }),
      'POST lots': refused(400, 'invalid_input', 'Check the details and try again.', [
        { field: 'areaId', message: 'Pick the village or phase this lot is in.' },
      ]),
      'PATCH lots/1': done,
    });
    const { user } = openApp('/lots');
    const inPhase1 = await screen.findByRole('list', { name: 'Lots, Phase 1' });
    expect(within(inPhase1).getAllByRole('button')).toEqual([button('Open Lot 14')]);
    const without = screen.getByRole('list', { name: 'Lots, Needs a phase' });
    expect(within(without).getAllByRole('button')).toEqual([button('Open Lot 2')]);

    await user.click(button('Add lot'));
    await user.type(screen.getByLabelText('Lot name'), 'Lot 3{Enter}');
    expect(await screen.findByText('Pick the village or phase this lot is in.')).toBeVisible();
    replies['POST lots'] = answer({ id: 3, name: 'Lot 3', area: places[1] });
    await user.click(screen.getByRole('radio', { name: 'Phase 2' }));
    await user.click(inDrawer('Add a lot', 'Add lot'));
    expect(await screen.findByRole('status')).toHaveTextContent('Lot 3 is on the list.');
    // Ready for the next lot of the same phase.
    expect(screen.getByRole('radio', { name: 'Phase 2' })).toBeChecked();

    await user.click(button('Open Lot 2'));
    await user.click(screen.getByRole('radio', { name: 'Phase 1' }));
    await user.click(button('Save'));

    expect(await screen.findByText('Lot 2 is saved.')).toBeVisible();
    expect(sent['POST lots']).toEqual([{ name: 'Lot 3' }, { name: 'Lot 3', areaId: 6 }]);
    expect(sent['PATCH lots/1']).toEqual([{ name: 'Lot 2', areaId: 5 }]);
  });

  it('says why a lot with people cannot be removed', async () => {
    const { sent, replies } = stubBackend({
      'GET auth/me': signedInAsAdmin,
      [LOTS]: TWO_LOTS,
      [PLACES]: NONE,
      'DELETE lots/2': refused(
        409,
        'lot_in_use',
        'People or bills belong to this lot, so it cannot be removed.',
      ),
    });
    const { user } = openApp('/lots');

    await user.click(await screen.findByRole('button', { name: 'Open Lot 14' }));
    await user.click(button('Remove lot'));
    // It asks first.
    expect(screen.getByRole('group', { name: /Remove Lot 14 from the list\?/ })).toBeVisible();
    expect(sent).not.toHaveProperty(['DELETE lots/2']);
    await user.click(button('Remove'));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'People or bills belong to this lot',
    );

    replies['DELETE lots/2'] = done;
    await user.click(button('Remove lot'));
    await user.click(button('Remove'));

    expect(await screen.findByText(/Lot 14 is off the list\./)).toBeVisible();
  });

  it('has a list to pick from when there are many phases', async () => {
    const places = [1, 2, 3, 4].map((id) => ({ id, name: `Maple Grove, Phase ${String(id)}` }));
    stubBackend({
      'GET auth/me': signedInAsAdmin,
      [LOTS]: NONE,
      [PLACES]: answer({ items: places, total: 4 }),
    });
    const { user } = openApp('/lots');

    await user.click(await screen.findByRole('button', { name: 'Add lot' }));

    expect(await screen.findByRole('combobox', { name: 'Village or phase' })).toBeVisible();
  });
});

describe('the invite page', () => {
  const LOOK_UP = 'POST invites/look-up';
  const forGuard = answer({
    organisation: 'Greenfield Village',
    role: 'security',
    email: EMAIL,
    accept: 'new_password',
  });
  const notValid = refused(400, 'invite_not_valid', 'This invite has expired or was already used.');

  it('says what the invite is for and creates the account', async () => {
    const { sent } = stubBackend({ [LOOK_UP]: forGuard, 'POST invites/accept': done });
    const { user } = openApp('/invite#token=made-up-token');

    expect(await heading('Join Greenfield Village')).toBeVisible();
    expect(screen.getByText('Work as a guard at Greenfield Village')).toBeVisible();
    expect(screen.getByText(/This invite works once/)).toHaveTextContent(EMAIL);
    await user.type(screen.getByLabelText('Full name'), 'Pedro Cruz');
    await user.type(screen.getByLabelText('Password'), 'made-up-password');
    await user.click(button('Create account'));

    expect(await screen.findByText('Account created')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Go to sign in' })).toBeVisible();
    expect(sent['POST invites/accept']).toEqual([
      { token: 'made-up-token', name: 'Pedro Cruz', password: 'made-up-password' },
    ]);
  });

  it.each(['/invite', '/invite#token=used'])('refuses %s', async (address) => {
    stubBackend({ [LOOK_UP]: notValid });

    openApp(address);

    expect(await screen.findByRole('alert')).toHaveTextContent('expired or was already used');
    expect(screen.queryByRole('button', { name: 'Create account' })).not.toBeInTheDocument();
  });

  it('shows what is wrong with the password beside it', async () => {
    stubBackend({
      [LOOK_UP]: forGuard,
      'POST invites/accept': refused(400, 'invalid_input', 'Check the details and try again.', [
        { field: 'password', message: 'Use at least 10 characters.' },
      ]),
    });
    const { user } = openApp('/invite#token=made-up-token');

    await user.type(await screen.findByLabelText('Password'), 'short');
    await user.click(button('Create account'));

    expect(await screen.findByText('Use at least 10 characters.')).toBeVisible();
  });
});
