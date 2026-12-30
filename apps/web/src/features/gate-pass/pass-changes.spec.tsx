import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  answer,
  done,
  openApp,
  refused,
  signedIn,
  signedInAsAdmin,
  stubBackend,
} from '../../test/open-app.tsx';
import { pickDate, sentDate } from '../../test/pick-date.ts';

const CHANGE = 'PATCH passes/7';
const CANCEL = 'POST passes/7/cancel';
const LIMIT = 'PUT lots/14/pass-limit';
const ABOUT = {
  lot: { id: 14, name: 'Phase 2, Lot 14' },
  timeZone: 'Asia/Manila',
  needsApproval: ['construction'],
};
const ANA = {
  id: 7,
  visitorName: 'Ana Cruz',
  type: 'guest',
  note: 'Birthday visit',
  people: 3,
  plateNumber: null,
  multiDay: false,
  startsAt: '2026-12-11T06:00:00.000Z',
  endsAt: '2026-12-11T12:00:00.000Z',
  status: 'active',
  visits: [],
};
const PASS = {
  ...ANA,
  lotId: 14,
  hoaName: 'Greenfield Village',
  lotName: 'Phase 2, Lot 14',
  timeZone: 'Asia/Manila',
  createdAt: '2026-12-11T05:40:00.000Z',
  rejectionReason: null,
  createdBy: null,
  isApproved: false,
  changes: 'all',
  backupCode: 'K7Q2M9XD',
  linkToken: 'made-up-token',
};
const LOT_PASSES = 'GET lots/14/passes?page=1&pageSize=50&group=active';
const LOT_HISTORY = 'GET lots/14/passes?page=1&pageSize=50&group=history';

const button = (name: string) => screen.findByRole('button', { name });

function open(address: string, replies: Parameters<typeof stubBackend>[0] = {}) {
  const backend = stubBackend({
    'GET auth/me': address.startsWith('/gate-passes') ? signedInAsAdmin : signedIn,
    'GET passes/7': answer(PASS),
    'GET pass-approvals?page=1&pageSize=50': answer({
      total: 0,
      items: [],
      timeZone: 'Asia/Manila',
    }),
    'GET pass-settings': answer({ needsApproval: ['construction'] }),
    'GET lots?pageSize=10&search=14': answer({ total: 1, items: [ABOUT.lot] }),
    'GET lots/14/pass-form': answer(ABOUT),
    'POST lots/14/passes': answer({ id: 7 }),
    [LOT_PASSES]: answer({
      ...ABOUT,
      activeLimit: 20,
      total: 1,
      items: [{ ...ANA, createdBy: 'Juan Cruz' }],
    }),
    [LOT_HISTORY]: answer({
      ...ABOUT,
      activeLimit: 20,
      total: 1,
      items: [{ ...ANA, id: 8, status: 'cancelled', createdBy: null }],
    }),
    [CHANGE]: done,
    [CANCEL]: done,
    [LIMIT]: done,
    ...replies,
  });
  return { ...backend, ...openApp(address) };
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-11T05:45:00Z'), shouldAdvanceTime: true });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('changing a pass', () => {
  it('starts from what it is, and sends only what is different', async () => {
    const { user, sent, replies } = open('/passes/7');
    await user.click(await button('Change or cancel'));
    await user.click(await button('Change pass'));

    expect(sentDate('startsAt')).toBe('2026-12-11T14:00');
    expect(sentDate('endsAt')).toBe('2026-12-11T20:00');
    expect(screen.getByLabelText('Note (optional)')).toHaveValue('Birthday visit');
    await user.click(screen.getByRole('button', { name: 'One more' }));
    await pickDate(user, 'Ends', '2026-12-11T21:00');
    replies['GET passes/7'] = answer({ ...PASS, people: 4 });
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('heading', { name: 'Ana Cruz + 3' })).toBeVisible();
    expect(sent[CHANGE]).toEqual([{ people: 4, endsAt: '2026-12-11T21:00' }]);
    expect(await button('Change or cancel')).toHaveFocus();
  });

  it('sends nothing when nothing changed, or on the way back', async () => {
    const { user, sent } = open('/passes/7');
    await user.click(await button('Change or cancel'));
    await user.click(await button('Change pass'));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await user.click(await button('Change or cancel'));
    await user.click(await button('Change pass'));
    await user.click(screen.getByRole('button', { name: 'One more' }));
    await user.click(screen.getByRole('button', { name: 'Back' }));

    expect(await button('Change or cancel')).toHaveFocus();
    expect(sent[CHANGE]).toBeUndefined();
  });

  it('shows a problem at its field', async () => {
    const { user } = open('/passes/7', {
      [CHANGE]: refused(400, 'invalid_input', 'Check the fields.', [
        { field: 'endsAt', message: 'Pick an end after the start.' },
      ]),
    });
    await user.click(await button('Change or cancel'));
    await user.click(await button('Change pass'));
    await pickDate(user, 'Ends', '2026-12-11T13:00');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^Ends/ })).toHaveAccessibleDescription(
        'Pick an end after the start.',
      );
    });
  });

  it.each([
    [true, 1],
    [false, 0],
  ])('warns about a new approval on a pass that was approved: %s', async (isApproved, times) => {
    const { user } = open('/passes/7', { 'GET passes/7': answer({ ...PASS, isApproved }) });
    await user.click(await button('Change or cancel'));
    await user.click(await button('Change pass'));

    expect(screen.queryAllByText(/has to approve this pass again/)).toHaveLength(times);
  });

  it('only adds people after check-in', async () => {
    const { user, sent } = open('/passes/7', {
      'GET passes/7': answer({ ...PASS, changes: 'people' }),
    });
    await user.click(await button('Add people'));

    expect(screen.queryByRole('button', { name: /^Starts/ })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Note (optional)')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'One fewer' }));
    expect(screen.getByRole('status')).toHaveTextContent('3');
    await user.click(screen.getByRole('button', { name: 'One more' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(sent[CHANGE]).toEqual([{ people: 4 }]);
    });
  });

  it.each(['people', 'none'])(
    'offers no cancelling when what can change is: %s',
    async (changes) => {
      open('/passes/7', { 'GET passes/7': answer({ ...PASS, changes }) });

      expect(await button('The visit')).toBeVisible();
      expect(screen.queryByRole('button', { name: 'Change or cancel' })).not.toBeInTheDocument();
    },
  );
});

describe('cancelling a pass', () => {
  it('asks first', async () => {
    const { user, sent, replies } = open('/passes/7');
    await user.click(await button('Change or cancel'));
    await user.click(await button('Cancel pass'));
    expect(screen.getByText(/^Cancel the pass of Ana Cruz\?/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Keep it' }));
    expect(sent[CANCEL]).toBeUndefined();

    await user.click(await button('Cancel pass'));
    replies['GET passes/7'] = answer({
      ...PASS,
      status: 'cancelled',
      changes: 'none',
      backupCode: null,
      linkToken: null,
    });
    await user.click(await button('Cancel pass'));

    expect(await screen.findByRole('heading', { level: 1, name: 'Pass cancelled' })).toBeVisible();
    expect(sent[CANCEL]).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Change or cancel' })).not.toBeInTheDocument();
  });

  it('says so when the visitor came in a moment ago', async () => {
    const { user } = open('/passes/7', {
      [CANCEL]: refused(409, 'pass_checked_in', 'The visitor has checked in.'),
    });
    await user.click(await button('Change or cancel'));
    await user.click(await button('Cancel pass'));
    await user.click(await button('Cancel pass'));

    expect(await screen.findByRole('alert')).toHaveTextContent('The visitor has checked in.');
  });
});

describe('the passes of a lot, for an admin', () => {
  it('goes from a search to the lot and to one of its passes', async () => {
    const { user, address } = open('/gate-passes/lots', {
      'GET passes/7': answer({
        ...PASS,
        createdBy: { name: 'Juan Cruz' },
        backupCode: null,
        linkToken: null,
      }),
    });
    await user.type(await screen.findByLabelText('Search lots'), '14');
    await user.click(await button('Passes of Phase 2, Lot 14'));
    const drawer = within(screen.getByRole('region', { name: 'Phase 2, Lot 14' }));
    expect(drawer.getByRole('list', { name: 'Active passes' })).toBeVisible();
    await user.click(drawer.getByRole('button', { name: 'Raise the limit' }));
    expect(await drawer.findByLabelText('Active passes for each member')).toHaveValue('20');
    await user.click(drawer.getByRole('link', { name: 'History of this lot' }));

    const active = within(await screen.findByRole('list', { name: 'Active passes' }));
    expect(active.getByText('Guest · Dec 11, 2–8 PM · 3 people · by Juan Cruz')).toBeVisible();
    const history = within(await screen.findByRole('list', { name: 'History' }));
    expect(history.getByText(/by a former resident$/)).toBeVisible();
    expect(history.getByText('Cancelled')).toBeVisible();

    await user.click(active.getByRole('link', { name: 'Open the pass of Ana Cruz' }));
    await user.click(await button('The visit'));
    expect(await screen.findByText('Juan Cruz')).toBeVisible();
    expect(address()).toBe('/gate-passes/7');
    expect(await button('Change or cancel')).toBeVisible();
    expect(
      screen.getByRole('link', { name: 'Back to passes for Phase 2, Lot 14' }),
    ).toHaveAttribute('href', '/gate-passes/lots/14');
  });

  it('makes a pass for the lot', async () => {
    const { user, sent, address } = open('/gate-passes/lots/14');
    await user.click(await screen.findByRole('link', { name: 'New pass' }));
    await user.type(await screen.findByLabelText('Visitor’s name'), 'Ana Cruz');
    expect(screen.getByText(/^Construction passes wait for an admin’s approval/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await pickDate(user, 'Ends', '2026-12-11T21:00');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Create pass' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Pass ready' })).toBeVisible();
    expect(address()).toBe('/gate-passes/7');
    expect(sent['POST lots/14/passes']).toMatchObject([{ visitorName: 'Ana Cruz' }]);
  });

  it('raises how many each member can have', async () => {
    const { user, sent } = open('/gate-passes/lots/14');
    const field = await screen.findByLabelText('Active passes for each member');
    expect(field).toHaveValue('20');
    await user.clear(field);
    await user.type(field, '60');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Saved.')).toBeVisible();
    expect(sent[LIMIT]).toEqual([{ activePasses: 60 }]);
  });

  it('is not for a member', async () => {
    const { address } = open('/gate-passes/lots/14', { 'GET auth/me': signedIn });

    await waitFor(() => {
      expect(address()).not.toBe('/gate-passes/lots/14');
    });
  });
});
