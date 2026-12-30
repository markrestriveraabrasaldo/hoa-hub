import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  answer,
  done,
  openApp,
  signedIn,
  signedInAsAdmin,
  signedInAsGuard,
  stubBackend,
} from '../../test/open-app.tsx';

const CREATE = 'POST lots/14/staff-passes';
const SETTINGS = 'PUT pass-settings';
const ABOUT = {
  lot: { id: 14, name: 'Phase 2, Lot 14' },
  timeZone: 'Asia/Manila',
  needsApproval: ['construction', 'staff'],
};
const TINA = {
  id: 7,
  visitorName: 'Tina Ramos',
  type: 'staff',
  note: null,
  people: 1,
  plateNumber: null,
  multiDay: true,
  workDays: [1, 2, 3, 4, 5, 6],
  workFrom: '07:00',
  workTo: '18:00',
  pausedAt: null,
  startsAt: '2026-12-11T05:40:00.000Z',
  endsAt: '2027-06-11T10:00:00.000Z',
  status: 'active',
  visits: [],
};
const PASS = {
  ...TINA,
  lotId: 14,
  hoaName: 'Maple Grove',
  lotName: 'Phase 2, Lot 14',
  timeZone: 'Asia/Manila',
  createdAt: '2026-12-11T05:40:00.000Z',
  rejectionReason: null,
  createdBy: null,
  isApproved: true,
  changes: 'pause_or_stop',
  backupCode: 'K7Q2M9XD',
  linkToken: 'made-up-token',
};
const visitOn = (day: string, status = 'out') => ({
  status,
  events: [
    { kind: 'check_in', gate: 'Main Gate', at: `${day}T23:02:00.000Z` },
    ...(status === 'out'
      ? [{ kind: 'check_out', gate: 'Main Gate', at: `${day}T23:58:00.000Z` }]
      : []),
  ],
});
const scanned = (result: string, more: object = {}) =>
  answer({ result, gate: 'Main Gate', otherGates: [], inside: null, pass: { ...PASS, ...more } });

const button = (name: string) => screen.findByRole('button', { name });

function open(
  address: string,
  replies: Parameters<typeof stubBackend>[0] = {},
  who: ReturnType<typeof answer> = signedIn,
) {
  const backend = stubBackend({
    'GET auth/me': who,
    'GET pass-form': answer(ABOUT),
    'GET passes/7': answer(PASS),
    [CREATE]: answer({ id: 7 }),
    ...replies,
  });
  return { ...backend, ...openApp(address) };
}

beforeEach(() => {
  // A Friday in Manila.
  vi.useFakeTimers({ now: new Date('2026-12-11T05:45:00Z'), shouldAdvanceTime: true });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('a new pass for household staff', () => {
  it('takes two steps: the person, then their days and hours', async () => {
    const { user, sent } = open('/passes/new', {
      'GET passes/7': answer({ ...PASS, status: 'waiting_approval' }),
    });
    await user.type(await screen.findByLabelText('Visitor’s name'), 'Tina Ramos');
    await user.click(screen.getByRole('radio', { name: /^Household staff/ }));
    expect(
      screen.getByText(
        'Your HOA Admin approves this pass once. After that it works on every work day.',
      ),
    ).toBeVisible();
    expect(screen.queryByText('Number of people')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Next' }));

    const ticket = screen.getByRole('region', { name: 'The pass so far' });
    expect(ticket).toHaveTextContent('Mon to Sat7:00 AM to 6:00 PM');
    expect(ticket).toHaveTextContent('Jun 11, 2027');
    await user.click(screen.getByRole('checkbox', { name: 'Sat' }));
    await user.click(screen.getByRole('checkbox', { name: 'Sun' }));
    await user.clear(screen.getByLabelText('To'));
    await user.type(screen.getByLabelText('To'), '17:30');
    await user.click(screen.getByRole('radio', { name: '3 months' }));
    expect(ticket).toHaveTextContent('Mar 11, 2027');
    await user.click(screen.getByRole('button', { name: 'Send for approval' }));

    expect(await screen.findByRole('heading', { name: 'Waiting for approval' })).toBeVisible();
    expect(sent[CREATE]).toEqual([
      {
        visitorName: 'Tina Ramos',
        workDays: [0, 1, 2, 3, 4, 5],
        workFrom: '07:00',
        workTo: '17:30',
        months: 3,
      },
    ]);
  });

  it('can’t be sent without a day', async () => {
    const { user } = open('/passes/new');
    await user.type(await screen.findByLabelText('Visitor’s name'), 'Tina Ramos');
    await user.click(screen.getByRole('radio', { name: /^Household staff/ }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    for (const day of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']) {
      await user.click(screen.getByRole('checkbox', { name: day }));
    }
    expect(screen.queryByRole('button', { name: 'Send for approval' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Pick the days' })).toBeVisible();
  });
});

describe('the page of a pass for household staff', () => {
  it('shows the days they came, the last one first', async () => {
    const { user } = open('/passes/7', {
      'GET passes/7': answer({
        ...PASS,
        visits: [
          visitOn('2026-12-08', 'closed_no_checkout'),
          visitOn('2026-12-09'),
          visitOn('2026-12-10', 'in'),
        ],
      }),
    });
    await user.click(await button('Days they came'));
    const drawer = screen.getByRole('region', { name: 'Days they came' });
    expect(drawer).toHaveTextContent(
      /Dec 11.*7:02 AM to still in.*Dec 10.*7:02 AM to 7:58 AM.*Dec 9.*7:02 AM to not recorded/,
    );
  });

  it('is paused and turned on again', async () => {
    const { user, sent, replies } = open('/passes/7', {
      'POST passes/7/pause': done,
      'POST passes/7/resume': done,
    });
    await user.click(await button('Pause or stop'));
    replies['GET passes/7'] = answer({ ...PASS, pausedAt: '2026-12-11T05:45:00.000Z' });
    await user.click(await button('Pause pass'));
    expect(await screen.findByRole('heading', { name: 'Pass paused' })).toBeVisible();
    expect(sent['POST passes/7/pause']).toHaveLength(1);

    await user.click(await button('Pause or stop'));
    replies['GET passes/7'] = answer(PASS);
    await user.click(await button('Turn on again'));
    expect(await screen.findByRole('heading', { name: 'Pass ready' })).toBeVisible();
    expect(sent['POST passes/7/resume']).toHaveLength(1);
  });

  it('asks before it stops for good', async () => {
    const { user, sent, replies } = open('/passes/7', { 'POST passes/7/cancel': done });
    await user.click(await button('Pause or stop'));
    await user.click(await button('Stop pass'));
    expect(screen.getByText(/^Stop the pass of Tina Ramos\?/)).toBeVisible();
    expect(sent['POST passes/7/cancel']).toBeUndefined();
    replies['GET passes/7'] = answer({ ...PASS, status: 'cancelled', changes: 'none' });
    await user.click(await button('Stop pass'));
    expect(await screen.findByRole('heading', { name: 'Pass cancelled' })).toBeVisible();
  });

  it('lets an admin stop it, and not pause it', async () => {
    const { user } = open(
      '/gate-passes/7',
      { 'GET passes/7': answer({ ...PASS, changes: 'stop', createdBy: { name: 'Juan Cruz' } }) },
      signedInAsAdmin,
    );
    await user.click(await button('Stop this pass'));
    expect(await button('Stop pass')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Pause pass' })).toBeNull();
  });
});

describe('household staff and the HOA Admin', () => {
  it('shows the days and hours to approve', async () => {
    const { user } = open(
      '/gate-passes',
      {
        'GET pass-approvals?page=1&pageSize=50': answer({
          total: 1,
          timeZone: 'Asia/Manila',
          items: [{ ...TINA, status: 'waiting_approval', lot: ABOUT.lot, createdBy: 'Juan Cruz' }],
        }),
      },
      signedInAsAdmin,
    );
    const list = await screen.findByRole('list', { name: 'Passes to approve' });
    expect(list).toHaveTextContent('Mon to Sat');
    await user.click(await button('Open the pass of Tina Ramos'));
    const ticket = screen.getByRole('region', { name: 'Gate pass' });
    expect(ticket).toHaveTextContent('Mon to Sat7:00 AM to 6:00 PM');
    expect(ticket).toHaveTextContent('Jun 11, 2027');
    expect(screen.getByText(/^You approve it once\./)).toBeVisible();
  });

  it('always waits, so its tick can’t be taken off', async () => {
    const { user, sent } = open(
      '/gate-passes/rules',
      {
        'GET pass-settings': answer({ needsApproval: ['construction', 'staff'] }),
        'GET pass-approvals?page=1&pageSize=50': answer({
          total: 0,
          items: [],
          timeZone: 'Asia/Manila',
        }),
        [SETTINGS]: done,
      },
      signedInAsAdmin,
    );
    expect(
      await screen.findByRole('checkbox', { name: 'Household staff (always on)' }),
    ).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: 'Guest' }));
    await user.click(await button('Save'));
    expect(await screen.findByText('Saved.')).toBeVisible();
    expect(sent[SETTINGS]).toEqual([{ needsApproval: ['construction', 'staff', 'guest'] }]);
  });
});

describe('household staff at the gate', () => {
  it.each([
    ['valid', {}, 'Valid', 'Friday is one of the work days'],
    ['not_a_work_day', { workDays: [1, 2] }, 'Not a work day', 'This pass is not for Fridays.'],
    ['outside_work_hours', {}, 'Outside the hours', 'They can come in from 7:00 AM to 6:00 PM.'],
    ['paused', {}, 'Paused', 'The resident paused this pass.'],
    ['already_used', {}, 'Already used', 'They already came in today with this pass.'],
  ])('answers %s', async (result, more, word, line) => {
    const { user } = open(
      '/gate',
      {
        'GET gate-duty': answer({
          gateId: 2,
          gates: [{ id: 2, name: 'Main Gate', kind: 'village', areas: [] }],
        }),
        'POST scans': scanned(result, more),
      },
      signedInAsGuard,
    );
    await user.type(await screen.findByLabelText('Backup code'), 'K7Q2M9XD');
    await user.click(await button('Check code'));
    const band = await screen.findByRole('region', { name: 'Result' });
    expect(within(band).getByText(word)).toBeVisible();
    expect(within(band).getByText(line)).toBeVisible();
    expect(screen.getByRole('region', { name: 'Pass' })).toHaveTextContent('Household staff');
  });
});
