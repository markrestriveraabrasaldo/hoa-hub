import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  answer,
  openApp,
  refused,
  signedIn,
  signedInAsGuard,
  stubBackend,
} from '../../test/open-app.tsx';

const ACTIVE = 'GET passes?page=1&pageSize=50&group=active';
const HISTORY = 'GET passes?page=1&pageSize=50&group=history';
const CREATE = 'POST lots/14/passes';
const ABOUT = {
  lot: { id: 14, name: 'Phase 2, Lot 14' },
  timeZone: 'Asia/Manila',
  needsApproval: ['construction'],
};
/** The list also says how many the member made and can have. */
const LIST = { ...ABOUT, activeCount: 2, activeLimit: 20 };
const ANA = {
  id: 7,
  visitorName: 'Ana Cruz',
  type: 'guest',
  note: 'Birthday visit',
  people: 3,
  plateNumber: 'ABC1234',
  multiDay: false,
  startsAt: '2026-12-11T06:00:00.000Z',
  endsAt: '2026-12-11T12:00:00.000Z',
  status: 'active',
  visits: [],
};
const CREW = {
  ...ANA,
  id: 8,
  visitorName: 'BuildRight crew',
  type: 'construction',
  people: 1,
  startsAt: '2026-12-12T00:00:00.000Z',
  endsAt: '2026-12-16T09:00:00.000Z',
  status: 'waiting_approval',
};
const DETAILS = {
  ...ANA,
  lotId: 14,
  createdBy: null,
  isApproved: false,
  changes: 'all',
  hoaName: 'Greenfield Village',
  lotName: 'Phase 2, Lot 14',
  timeZone: 'Asia/Manila',
  createdAt: '2026-12-11T05:40:00.000Z',
  rejectionReason: null,
  backupCode: 'K7Q2M9XD',
  linkToken: 'made-up-token',
};

/** What a guard recorded. */
const event = (kind: string, gate: string, at: string) => ({ kind, gate, at });

const heading = (name: string) => screen.findByRole('heading', { level: 1, name });
const listed = async () =>
  within(await screen.findByRole('list', { name: 'Gate passes' }))
    .getAllByRole('link')
    .map(({ textContent }) => textContent.replaceAll('\u00A0', ' '));

function open(address: string, replies: Parameters<typeof stubBackend>[0] = {}) {
  const backend = stubBackend({
    'GET auth/me': signedIn,
    'GET pass-form': answer(ABOUT),
    [ACTIVE]: answer({ ...LIST, total: 2, items: [ANA, CREW] }),
    [HISTORY]: answer({ ...LIST, total: 0, items: [] }),
    [CREATE]: answer({ id: 7 }),
    'GET passes/7': answer(DETAILS),
    ...replies,
  });
  return { ...backend, ...openApp(address) };
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-11T05:35:00Z'), shouldAdvanceTime: true });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the passes of a lot', () => {
  it('shows each with its time, visitor and status', async () => {
    open('/passes');

    expect(await heading('Gate passes')).toBeVisible();
    expect(await screen.findByText('2 of 20 active passes')).toBeVisible();
    expect(await listed()).toEqual([
      'Today 2–8 PM Ana Cruz Guest · 3 people Valid',
      'Dec 12–16 BuildRight crew Construction · 1 person Needs approval',
    ]);
    expect(screen.getByRole('link', { name: 'Passes' })).toHaveAttribute('aria-current', 'page');
  });

  it('keeps what ended apart', async () => {
    const { user, address } = open('/passes', {
      [HISTORY]: answer({
        ...LIST,
        total: 3,
        items: [
          { ...ANA, status: 'ended' },
          { ...CREW, status: 'not_approved' },
          { ...ANA, id: 9, status: 'cancelled' },
        ],
      }),
    });
    await user.click(await screen.findByRole('link', { name: 'History' }));

    await waitFor(async () => {
      expect(await listed()).toEqual([
        expect.stringMatching(/Ended$/),
        expect.stringMatching(/Not approved$/),
        expect.stringMatching(/Cancelled$/),
      ]);
    });
    expect(address()).toBe('/passes/history');
  });

  it('says when the visitor came in and left', async () => {
    const cameIn = event('check_in', 'East Outer Gate', '2026-12-11T06:05:00.000Z');
    const second = event('check_in', 'North Gate', '2026-12-11T06:12:00.000Z');
    const left = event('check_out', 'North Gate', '2026-12-11T09:10:00.000Z');
    const inside = { status: 'in', events: [cameIn, second] };
    const out = { status: 'out', events: [cameIn, second, left] };
    const crew = { ...CREW, status: 'active', multiDay: true };
    open('/passes', {
      [ACTIVE]: answer({
        ...LIST,
        total: 5,
        items: [
          { ...ANA, visits: [inside] },
          { ...ANA, id: 11, visits: [out] },
          {
            ...ANA,
            id: 12,
            status: 'ended',
            visits: [{ ...inside, status: 'closed_no_checkout' }],
          },
          { ...crew, id: 13, visits: [inside, out] },
          { ...crew, id: 14, visits: [out, inside] },
        ],
      }),
    });

    expect(await listed()).toEqual([
      'Today 2–8 PM Ana Cruz Guest · 3 people In 2:05 PM Checked in',
      'Today 2–8 PM Ana Cruz Guest · 3 people In 2:05 PM · Out 5:10 PM Checked out',
      'Today 2–8 PM Ana Cruz Guest · 3 people In 2:05 PM · No check-out recorded Ended',
      'Dec 12–16 BuildRight crew Construction · 1 person In Dec 11, 2:05 PM · Out Dec 11, 5:10 PM Valid',
      'Dec 12–16 BuildRight crew Construction · 1 person In Dec 11, 2:05 PM Checked in',
    ]);
  });

  it('says so when there are none', async () => {
    open('/passes', { [ACTIVE]: answer({ ...LIST, total: 0, items: [] }) });

    expect(await screen.findByText(/^No active passes/)).toBeVisible();
  });

  it('says which types wait for an admin in this HOA', async () => {
    const about = { ...LIST, needsApproval: ['service', 'construction'] };
    open('/passes', { [ACTIVE]: answer({ ...about, total: 0, items: [] }) });

    expect(
      await screen.findByText(
        'Service and construction passes wait for your admin’s approval. Guest and delivery passes work right away.',
      ),
    ).toBeVisible();
  });

  it('is not for a guard', async () => {
    const { address } = open('/passes', { 'GET auth/me': signedInAsGuard });

    await waitFor(() => {
      expect(address()).not.toBe('/passes');
    });
  });
});

describe('a new pass', () => {
  it('goes from the list to the ticket with its code', async () => {
    const { user, sent, address } = open('/passes');
    await user.click(await screen.findByRole('link', { name: 'New pass' }));

    expect(await heading('New gate pass')).toBeVisible();
    await user.type(await screen.findByLabelText('Visitor’s name'), 'Ana Cruz');
    await user.type(screen.getByLabelText('Note (optional)'), 'Birthday visit');
    await user.click(screen.getByRole('button', { name: 'One more' }));
    await user.click(screen.getByRole('button', { name: 'One more' }));
    await user.type(screen.getByLabelText('Plate number (optional)'), 'ABC 1234');
    // 1:35 PM where the HOA is, so a quarter to 2.
    expect(screen.getByLabelText('Starts')).toHaveValue('2026-12-11T13:45');
    await user.type(screen.getByLabelText('Ends'), '2026-12-11T20:00');
    await user.click(screen.getByRole('button', { name: 'Create pass' }));

    expect(await heading('Pass ready')).toBeVisible();
    expect(address()).toBe('/passes/7');
    expect(sent[CREATE]).toEqual([
      {
        visitorName: 'Ana Cruz',
        type: 'guest',
        note: 'Birthday visit',
        people: 3,
        plateNumber: 'ABC 1234',
        multiDay: false,
        startsAt: '2026-12-11T13:45',
        endsAt: '2026-12-11T20:00',
      },
    ]);
  });

  it('sends a construction pass for more days', async () => {
    const { user, sent } = open('/passes/new');
    await user.click(await screen.findByRole('radio', { name: 'Construction' }));
    await user.click(screen.getByRole('radio', { name: 'Multi-day (up to 7)' }));
    await user.click(screen.getByRole('button', { name: 'Create pass' }));

    await waitFor(() => {
      expect(sent[CREATE]).toMatchObject([{ type: 'construction', multiDay: true, people: 1 }]);
    });
  });

  it('counts from 1 to 20 people', async () => {
    const { user } = open('/passes/new');
    await user.click(await screen.findByRole('button', { name: 'One fewer' }));
    const people = screen.getByRole('status');
    expect(people).toHaveTextContent('1');
    for (let times = 0; times < 25; times += 1) {
      await user.click(screen.getByRole('button', { name: 'One more' }));
    }
    expect(people).toHaveTextContent('20');
  });

  it('shows each problem at its field, and keeps what was typed', async () => {
    const { user, address } = open('/passes/new', {
      [CREATE]: refused(400, 'invalid_input', 'Check the fields.', [
        { field: 'visitorName', message: 'Enter the name of your visitor.' },
        { field: 'endsAt', message: 'Pick when the visit ends.' },
      ]),
    });
    await user.type(await screen.findByLabelText('Plate number (optional)'), 'ABC 1234');
    await user.click(screen.getByRole('button', { name: 'Create pass' }));

    await waitFor(() => {
      expect(screen.getByLabelText('Visitor’s name')).toHaveAccessibleDescription(
        'Enter the name of your visitor.',
      );
    });
    expect(screen.getByLabelText('Ends')).toHaveAccessibleDescription('Pick when the visit ends.');
    expect(screen.getByLabelText('Plate number (optional)')).toHaveValue('ABC 1234');
    expect(address()).toBe('/passes/new');
  });
});

describe('one pass', () => {
  it('is a ticket with the visitor, the times and the code', async () => {
    open('/passes/7');

    const ticket = within(await screen.findByRole('region', { name: 'Gate pass' }));
    expect(ticket.getByRole('heading', { name: 'Ana Cruz + 2' })).toBeVisible();
    expect(ticket.getByText('Guest · going to Phase 2, Lot 14')).toBeVisible();
    expect(ticket.getByText('2–8 PM')).toBeVisible();
    expect(ticket.getByText('K7Q2 M9XD')).toBeVisible();
    expect(ticket.getByText('Valid')).toBeVisible();
    expect(screen.getByText('Dec 11, 1:40 PM')).toBeVisible();
  });

  it('has the time at every gate', async () => {
    const visits = [
      {
        status: 'out',
        events: [
          event('check_in', 'East Outer Gate', '2026-12-11T06:05:00.000Z'),
          event('check_in', 'North Gate', '2026-12-11T06:12:00.000Z'),
          event('check_out', 'North Gate', '2026-12-11T09:10:00.000Z'),
        ],
      },
      {
        status: 'closed_no_checkout',
        events: [event('check_in', 'North Gate', '2026-12-12T06:00:00.000Z')],
      },
      { status: 'in', events: [event('check_in', 'North Gate', '2026-12-13T06:00:00.000Z')] },
    ];
    open('/passes/7', { 'GET passes/7': answer({ ...DETAILS, multiDay: true, visits }) });

    expect(await heading('Checked in')).toBeVisible();
    const rows = [...screen.getAllByRole('term')].map(
      (term) => `${term.textContent}: ${term.nextElementSibling?.textContent ?? ''}`,
    );
    expect(rows.slice(-8)).toEqual([
      'Note: Birthday visit',
      'In at East Outer Gate: Dec 11, 2:05 PM',
      'In at North Gate: Dec 11, 2:12 PM',
      'Out at North Gate: Dec 11, 5:10 PM',
      'In at North Gate: Dec 12, 2 PM',
      'Checked out: Not recorded',
      'In at North Gate: Dec 13, 2 PM',
      'Checked out: Not yet',
    ]);
  });

  it.each([
    ['active', 'Not yet'],
    ['ended', 'Never'],
  ])('says so when nobody came in on one that is %s', async (status, text) => {
    open('/passes/7', { 'GET passes/7': answer({ ...DETAILS, status }) });

    expect(await screen.findByText('Checked in')).toBeVisible();
    expect(screen.getByText(text)).toBeVisible();
  });

  it('says that an admin still has to approve it', async () => {
    open('/passes/7', { 'GET passes/7': answer({ ...DETAILS, status: 'waiting_approval' }) });

    expect(await heading('Waiting for approval')).toBeVisible();
    expect(screen.getByText(/has to approve this pass before it starts/)).toBeVisible();
  });

  it('says why an admin rejected it', async () => {
    const rejected = {
      status: 'rejected',
      rejectionReason: 'No permit yet',
      backupCode: null,
      linkToken: null,
    };
    open('/passes/7', { 'GET passes/7': answer({ ...DETAILS, ...rejected }) });

    expect(await heading('Pass rejected')).toBeVisible();
    expect(screen.getByText(/Your HOA Admin said: No permit yet/)).toBeVisible();
  });

  it.each([
    ['active', 'Only the person who made this pass can see its codes.'],
    ['ended', 'This pass can’t be used any more.'],
  ])('explains why there is no code on a pass that is %s', async (status, reason) => {
    open('/passes/7', {
      'GET passes/7': answer({ ...DETAILS, status, backupCode: null, linkToken: null }),
    });

    expect(await screen.findByText(reason)).toBeVisible();
    expect(screen.queryByText('Backup code')).not.toBeInTheDocument();
  });
});
