import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  answer,
  done,
  openApp,
  refused,
  signedInAsAdmin,
  signedInAsGuard,
  stubBackend,
} from '../../test/open-app.tsx';

const NONE = answer({ items: [], total: 0 });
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
const NORTH = { id: 1, name: 'North Gate', areas: [PHASE_4, PHASE_5] };
const SOUTH = { id: 2, name: 'South Gate', areas: [PHASE_6] };

const button = (name: string) => screen.getByRole('button', { name });

describe('the gates of an HOA', () => {
  const GATES = 'GET gates?page=1&pageSize=50';
  const asAdmin = {
    'GET auth/me': signedInAsAdmin,
    'GET members?page=1&pageSize=50&group=guards_and_admins': NONE,
    'GET invites?page=1&pageSize=50': NONE,
    'GET gates/areas?pageSize=100': answer({ items: [PHASE_4, PHASE_5, PHASE_6], total: 3 }),
    'GET gates/guards?pageSize=100': answer({ items: [RICO], total: 1 }),
    [GATES]: answer({
      items: [
        { ...NORTH, guards: [RICO] },
        { ...SOUTH, areas: [], guards: [] },
      ],
      total: 2,
    }),
  };

  it('shows what each covers and who works there', async () => {
    stubBackend(asAdmin);

    openApp('/guards-and-admins');

    expect(
      await screen.findByText('Covers Phase 4 and Phase 5 · guards: Rico Santos'),
    ).toBeVisible();
    expect(screen.getByText('Covers nothing yet · no guards yet')).toBeVisible();
  });

  it('names the villages when it covers more than one', async () => {
    stubBackend({
      ...asAdmin,
      [GATES]: answer({ items: [{ ...NORTH, areas: [PHASE_4, PHASE_6], guards: [] }], total: 1 }),
    });

    openApp('/guards-and-admins');

    expect(await screen.findByText(/Covers Maple Grove, Phase 4 and Aspen, Phase 6/)).toBeVisible();
  });

  it('adds the first one, and says what is missing', async () => {
    const { sent, replies } = stubBackend({
      ...asAdmin,
      [GATES]: NONE,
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

    await user.click(await screen.findByRole('button', { name: 'Edit North Gate' }));
    await user.click(await screen.findByLabelText('Maple Grove, Phase 5'));
    await user.click(screen.getByLabelText('Rico Santos'));
    await user.click(button('Save gate'));

    expect(await screen.findByRole('button', { name: 'Edit North Gate' })).toBeVisible();
    expect(sent['PUT gates/1']).toEqual([{ name: 'North Gate', areaIds: [4], guardIds: [] }]);
  });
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

    await user.click(await screen.findByLabelText(/North Gate/));
    expect(screen.getByText('Covers Phase 4 and Phase 5')).toBeVisible();
    replies[DUTY] = answer({ gateId: 1, gates: [NORTH, SOUTH] });
    await user.click(button('Go on duty'));

    expect(await screen.findByText('On duty')).toBeVisible();
    expect(screen.getByText('North Gate')).toBeVisible();
    await user.click(button('Change gate'));
    await user.click(screen.getByLabelText(/South Gate/));
    replies[DUTY] = answer({ gateId: 2, gates: [NORTH, SOUTH] });
    await user.click(button('Go on duty'));

    expect(await screen.findByText('South Gate')).toBeVisible();
    expect(sent['PUT gate-duty']).toEqual([{ gateId: 1 }, { gateId: 2 }]);
  });

  it('says so when an admin took them off the gate in the meantime', async () => {
    const { replies } = stubBackend({
      ...asGuard,
      'PUT gate-duty': refused(
        403,
        'not_assigned_to_gate',
        'You are not assigned to this gate. Ask your HOA Admin.',
      ),
    });
    const { user } = openApp('/gate');

    await user.click(await screen.findByLabelText(/North Gate/));
    replies[DUTY] = answer({ gateId: null, gates: [SOUTH] });
    await user.click(button('Go on duty'));

    expect(await screen.findByRole('alert')).toHaveTextContent('You are not assigned');
    await waitFor(() => {
      expect(screen.queryByLabelText(/North Gate/)).not.toBeInTheDocument();
    });
  });

  it('cannot be chosen before an admin puts them at one', async () => {
    stubBackend({ ...asGuard, [DUTY]: answer({ gateId: null, gates: [] }) });

    openApp('/gate');

    expect(await screen.findByText(/has not put you at a gate yet/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Go on duty' })).not.toBeInTheDocument();
  });
});
