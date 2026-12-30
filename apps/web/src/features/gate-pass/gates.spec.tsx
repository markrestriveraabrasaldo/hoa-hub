import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  answer,
  done,
  openApp,
  refused,
  signedInAsAdmin,
  signedInAsGuard,
  signedInToEstate,
  stubBackend,
} from '../../test/open-app.tsx';

const NONE = answer({ items: [], total: 0 });
/** Gates as an admin gets them. */
const gatesAnswer = (items: readonly object[]) =>
  answer({
    items: items.map((one) => ({ onDuty: [], ...one })),
    total: items.length,
    timeZone: 'Asia/Manila',
  });
const minutesAgo = (count: number) => new Date(Date.now() - count * 60_000).toISOString();
const phase = (id: number, villageName = 'Maple Grove') => ({
  id,
  name: `${villageName}, Phase ${String(id)}`,
  shortName: `Phase ${String(id)}`,
  villageName,
});
const PHASE_4 = phase(4);
const PHASE_5 = phase(5);
const PHASE_6 = phase(6, 'Aspen');
const RICO = { id: 21, name: 'Rico Santos' };
const ELMA = { id: 23, name: 'Elma Cruz' };
const NORTH = { id: 1, name: 'North Gate', kind: 'village', areas: [PHASE_4, PHASE_5] };
const SOUTH = { id: 2, name: 'South Gate', kind: 'village', areas: [PHASE_6] };

const button = (name: string) => screen.getByRole('button', { name });
/** Who works at a gate, and where they are now. */
const rowsAt = (gate: string) =>
  within(screen.getByRole('list', { name: `Who works at ${gate}` }))
    .getAllByRole('listitem')
    .map((row) => row.textContent);

describe('the gates of an HOA', () => {
  const GATES = 'GET gates?page=1&pageSize=50';
  const asAdmin = {
    'GET auth/me': signedInAsAdmin,
    'GET members?page=1&pageSize=50&group=guards_and_admins': NONE,
    'GET invites?page=1&pageSize=50': NONE,
    'GET gates/areas?pageSize=100': answer({ items: [PHASE_4, PHASE_5, PHASE_6], total: 3 }),
    'GET gates/guards?pageSize=100': answer({ items: [RICO], total: 1 }),
    [GATES]: gatesAnswer([
      { ...NORTH, guards: [RICO] },
      { ...SOUTH, areas: [], guards: [] },
    ]),
  };

  it('shows what each covers and who works there', async () => {
    stubBackend(asAdmin);

    openApp('/guards-and-admins');

    const covers = await screen.findByRole('list', { name: 'What North Gate covers' });
    expect(
      within(covers)
        .getAllByRole('listitem')
        .map((one) => one.textContent),
    ).toEqual(['Phase 4', 'Phase 5']);
    expect(screen.getByText('Works here: Rico Santos')).toBeVisible();
    expect(screen.getByText('Covers nothing yet')).toBeVisible();
    expect(screen.getByText('No guards yet')).toBeVisible();
  });

  it('shows who is on duty there now, and that nobody is at another', async () => {
    stubBackend({
      ...asAdmin,
      [GATES]: gatesAnswer([
        {
          ...NORTH,
          guards: [RICO, ELMA],
          onDuty: [{ ...RICO, since: minutesAgo(5 * 24 * 60), lastUsedAt: minutesAgo(3) }],
        },
        { ...SOUTH, guards: [RICO] },
      ]),
    });
    const { user } = openApp('/guards-and-admins');

    const [north, south] = within(await screen.findByRole('list', { name: 'Gates' }))
      .getAllByRole('heading', { level: 2 })
      .map((name) => name.closest('li'));
    expect(north).toHaveTextContent('Rico Santos is on duty');
    expect(north).toHaveTextContent(/Since \w+ \d+, .*[AP]MLast used the app 3 minutes ago/);
    expect(south).toHaveTextContent('Nobody is on duty');

    await user.click(button('Open North Gate'));
    expect(rowsAt('North Gate')).toEqual(['Rico Santos On duty', 'Elma Cruz Not here now']);
    expect(screen.queryByLabelText('Gate name')).not.toBeInTheDocument();
    await user.click(button('Open South Gate'));
    expect(rowsAt('South Gate')).toEqual(['Rico Santos At North Gate']);
  });

  it('names the villages when it covers more than one', async () => {
    stubBackend({
      ...asAdmin,
      [GATES]: gatesAnswer([{ ...NORTH, areas: [PHASE_4, PHASE_6], guards: [] }]),
    });

    openApp('/guards-and-admins');

    const covers = await screen.findByRole('list', { name: 'What North Gate covers' });
    expect(covers).toHaveTextContent('Maple Grove, Phase 4Aspen, Phase 6');
  });

  it('adds the first one, and says what is missing', async () => {
    const { sent, replies } = stubBackend({
      ...asAdmin,
      [GATES]: gatesAnswer([]),
      'POST gates': refused(400, 'invalid_input', 'Check the details and try again.', [
        { field: 'areaIds', message: 'Pick what the gate covers.' },
      ]),
    });
    const { user } = openApp('/guards-and-admins');
    expect(await screen.findByText('No gates yet.')).toBeVisible();

    await user.click(button('Add gate'));
    await user.type(await screen.findByLabelText('Gate name'), 'West Gate');
    await user.click(button('Save gate'));
    expect(await screen.findByText('Pick what the gate covers.')).toBeVisible();

    replies['POST gates'] = answer({ id: 3 });
    replies[GATES] = asAdmin[GATES];
    const covers = within(screen.getByRole('group', { name: 'Covers' }));
    await user.click(covers.getByLabelText('Maple Grove, Phase 4'));
    await user.click(covers.getByLabelText('Aspen, Phase 6'));
    await user.click(screen.getByLabelText('Rico Santos'));
    await user.click(button('Save gate'));

    expect(await screen.findByText('North Gate')).toBeVisible();
    expect(sent['POST gates']).toEqual([
      { name: 'West Gate', areaIds: [], guardIds: [] },
      { name: 'West Gate', areaIds: [4, 6], guardIds: [21] },
    ]);
  });

  it('changes one, starting from what it has', async () => {
    const { sent } = stubBackend({ ...asAdmin, 'PUT gates/1': done });
    const { user } = openApp('/guards-and-admins');

    await user.click(await screen.findByRole('button', { name: 'Open North Gate' }));
    await user.click(button('Change this gate'));
    expect(screen.getByRole('region', { name: 'North Gate' })).toHaveFocus();
    await user.click(await screen.findByLabelText('Maple Grove, Phase 5'));
    await user.click(screen.getByLabelText('Rico Santos'));
    await user.click(button('Save gate'));

    expect(await screen.findByText('North Gate is saved.')).toBeVisible();
    expect(screen.queryByLabelText('Gate name')).not.toBeInTheDocument();
    expect(button('Open North Gate')).toHaveFocus();
    expect(sent['PUT gates/1']).toEqual([{ name: 'North Gate', areaIds: [4], guardIds: [] }]);
  });
});

describe('the people of an HOA', () => {
  it('have the gates they work at beside them', async () => {
    const person = {
      email: 'someone@hoa-hub.test',
      phone: null,
      role: 'security',
      lotName: null,
      residency: null,
      removedAt: null,
      erased: false,
      isBack: false,
      isYou: false,
      area: null,
    };
    stubBackend({
      'GET auth/me': signedInAsAdmin,
      'GET members?page=1&pageSize=50&group=guards_and_admins': answer({
        items: [
          { ...person, ...RICO },
          { ...person, ...ELMA },
          { ...person, id: 22, name: 'Lito Ramos' },
        ],
        total: 3,
      }),
      'GET invites?page=1&pageSize=50': NONE,
      'GET gates?page=1&pageSize=50': gatesAnswer([
        {
          ...NORTH,
          guards: [RICO, ELMA],
          onDuty: [{ ...RICO, since: minutesAgo(30), lastUsedAt: minutesAgo(3) }],
        },
        { ...SOUTH, guards: [RICO] },
      ]),
    });
    openApp('/guards-and-admins/people');

    const guards = within(await screen.findByRole('list', { name: 'Guards' }));
    expect(await guards.findByText('North Gate, South Gate')).toBeVisible();
    expect(guards.getByText('No gate yet')).toBeVisible();
    const [rico, elma, lito] = guards.getAllByRole('listitem');
    expect(rico).toHaveTextContent(/On duty at North Gate, since .*[AP]M/);
    expect(elma).toHaveTextContent('North GateNot at a gate now');
    expect(lito).not.toHaveTextContent('Not at a gate now');
  });
});

describe('the gates of an estate', () => {
  const GATES = 'GET gates?page=1&pageSize=50';
  const EAST = { id: 5, name: 'East Gate', kind: 'outer', areas: [PHASE_4], guards: [] };
  const asEstateAdmin = {
    'GET auth/me': signedInToEstate('estate_admin'),
    'GET members?page=1&pageSize=50&group=guards_and_admins': NONE,
    'GET members?page=1&pageSize=50&group=removed': NONE,
    'GET invites?page=1&pageSize=50': NONE,
    'GET gates/areas?pageSize=100': answer({ items: [PHASE_4], total: 1 }),
    'GET gates/guards?pageSize=100': NONE,
    [GATES]: gatesAnswer([EAST]),
  };

  it('are the first page of an Estate Admin, whose menu has nothing of an HOA', async () => {
    stubBackend(asEstateAdmin);

    openApp('/');

    expect(await screen.findByText('Outer gate')).toBeVisible();
    expect(screen.getByRole('list', { name: 'What East Gate covers' })).toHaveTextContent(
      'Phase 4',
    );
    expect(screen.getByText('Greenwoods Estate')).toBeVisible();
    const menu = within(screen.getByRole('navigation', { name: 'Main' }));
    const pages = ['Gates and guards', 'Gate log', 'Notifications', 'Audit trail', 'Your account'];
    for (const name of pages) {
      expect(menu.getByRole('link', { name })).toBeVisible();
    }
    expect(menu.getAllByRole('link')).toHaveLength(pages.length);
  });

  it('are an outer gate, or one that several HOAs share', async () => {
    const { sent } = stubBackend({ ...asEstateAdmin, 'POST gates': answer({ id: 6 }) });
    const { user } = openApp('/guards-and-admins');

    await user.click(await screen.findByRole('button', { name: 'Add gate' }));
    expect(await screen.findByRole('radio', { name: /Outer gate/ })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: /Shared gate/ }));
    await user.type(screen.getByLabelText('Gate name'), 'WC Shared Gate');
    await user.click(screen.getByLabelText('Maple Grove, Phase 4'));
    await user.click(button('Save gate'));

    expect(await screen.findByText('WC Shared Gate is saved.')).toBeVisible();
    expect(sent['POST gates']).toEqual([
      { name: 'WC Shared Gate', kind: 'village', areaIds: [4], guardIds: [] },
    ]);
  });

  it('come with an invite for a guard or an Estate Admin, never an HOA Admin', async () => {
    const { sent } = stubBackend({ ...asEstateAdmin, 'POST invites': done });
    const { user } = openApp('/guards-and-admins/invites');

    await user.click(await screen.findByRole('button', { name: 'Invite' }));
    await user.type(screen.getByLabelText('Email'), 'nilo.garcia@hoa-hub.test');
    expect(within(screen.getByRole('group', { name: 'Role' })).getAllByRole('radio')).toHaveLength(
      2,
    );
    await user.click(screen.getByRole('radio', { name: 'Estate Admin' }));
    await user.click(button('Send invite'));

    expect(await screen.findByText(/We sent an invite to nilo.garcia/)).toBeVisible();
    expect(sent['POST invites']).toEqual([
      { email: 'nilo.garcia@hoa-hub.test', role: 'estate_admin' },
    ]);
  });

  it('come with a list of those removed, whose details can be erased', async () => {
    const REMOVED = 'GET members?page=1&pageSize=50&group=removed';
    const nilo = {
      id: 7,
      name: 'Nilo Garcia',
      email: 'nilo.garcia@hoa-hub.test',
      phone: null,
      role: 'security',
      lotName: null,
      residency: null,
      removedAt: '2026-12-20T00:00:00.000Z',
      erased: false,
      isBack: false,
      isYou: false,
      area: null,
    };
    const { sent, replies } = stubBackend({
      ...asEstateAdmin,
      [REMOVED]: answer({ items: [nilo], total: 1 }),
      'POST members/7/erase': done,
    });
    const { user } = openApp('/guards-and-admins/people');

    await user.click(await screen.findByRole('button', { name: 'Open Nilo Garcia' }));
    await user.click(button('Erase details of Nilo Garcia'));
    expect(screen.getByText(/This cannot be undone/)).toBeVisible();
    expect(sent['POST members/7/erase']).toBeUndefined();
    replies[REMOVED] = answer({
      items: [{ ...nilo, name: 'Former guard', email: null, erased: true }],
      total: 1,
    });
    await user.click(button('Erase'));

    expect(await screen.findByRole('region', { name: 'Former guard' })).toBeVisible();
    expect(screen.queryByText(/Nilo/)).not.toBeInTheDocument();
  });

  it.each(['/members', '/lots', '/dues', '/map', '/hoas', '/gate'])(
    'are all an Estate Admin sees: %s leads back to them',
    async (address) => {
      stubBackend(asEstateAdmin);

      const app = openApp(address);

      expect(await screen.findByRole('heading', { name: 'Gates and guards' })).toBeVisible();
      expect(app.address()).toBe('/guards-and-admins');
    },
  );
});

describe("a guard's gate", () => {
  const DUTY = 'GET gate-duty';
  const asGuard = {
    'GET auth/me': signedInAsGuard,
    [DUTY]: answer({ gateId: null, gates: [NORTH, SOUTH] }),
  };

  it('is chosen after signing in, and can be changed', async () => {
    const { sent, replies } = stubBackend({ ...asGuard, 'PUT gate-duty': done });
    const { user } = openApp('/');

    const north = await screen.findByRole('button', { name: /^North Gate/ });
    expect(north).toHaveTextContent('Covers Phase 4 and Phase 5');
    replies[DUTY] = answer({ gateId: 1, gates: [NORTH, SOUTH] });
    await user.click(north);

    expect(await screen.findByText('On duty')).toBeVisible();
    expect(screen.getByText('North Gate')).toBeVisible();
    await user.click(button('Change gate'));
    expect(screen.getByRole('button', { name: /^North Gate/ })).toHaveAttribute(
      'aria-current',
      'true',
    );
    replies[DUTY] = answer({ gateId: 2, gates: [NORTH, SOUTH] });
    await user.click(screen.getByRole('button', { name: /^South Gate/ }));

    expect(await screen.findByText('South Gate')).toBeVisible();
    expect(sent['PUT gate-duty']).toEqual([{ gateId: 1 }, { gateId: 2 }]);
  });

  it('says so when an admin took them off the gate in the meantime', async () => {
    const { replies } = stubBackend({
      ...asGuard,
      'PUT gate-duty': refused(
        403,
        'not_assigned_to_gate',
        'You are not assigned to this gate. Ask your admin.',
      ),
    });
    const { user } = openApp('/gate');

    const north = await screen.findByRole('button', { name: /^North Gate/ });
    replies[DUTY] = answer({ gateId: null, gates: [SOUTH] });
    await user.click(north);

    expect(await screen.findByRole('alert')).toHaveTextContent('You are not assigned');
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /^North Gate/ })).not.toBeInTheDocument();
    });
  });

  it('cannot be chosen before an admin puts them at one', async () => {
    stubBackend({ ...asGuard, [DUTY]: answer({ gateId: null, gates: [] }) });

    openApp('/gate');

    expect(await screen.findByText(/has not put you at a gate yet/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Go on duty' })).not.toBeInTheDocument();
  });

  it('is all there is for a guard of an estate, with no map', async () => {
    stubBackend({
      'GET auth/me': signedInToEstate('security'),
      [DUTY]: answer({ gateId: 1, gates: [NORTH] }),
      'GET auth/account': answer({
        name: 'Nilo Garcia',
        email: 'nilo.garcia@hoa-hub.test',
        phone: null,
        signsInWith: { google: false, password: true },
      }),
    });
    const { user } = openApp('/');

    expect(await screen.findByText('On duty')).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Map' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Account' }));
    expect(await screen.findByText('Nilo Garcia')).toBeVisible();
    expect(within(screen.getByRole('main')).getByText('Greenwoods Estate')).toBeVisible();
  });
});
