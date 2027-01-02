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
import { pickDate, sentDate } from '../../test/pick-date.ts';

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
      'Dec 12–16 BuildRight crew Construction · 1 person Needs approval',
    ]);
    const next = within(screen.getByRole('region', { name: 'Next to come' }));
    expect(next.getByRole('link')).toHaveTextContent(
      'Ana Cruz Guest · 3 people Date Dec 11 Time 2–8 PM Ready to share Valid',
    );
    expect(screen.getByRole('heading', { name: 'Later' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Active 2' })).toHaveAttribute('href', '/passes');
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
      'Today 2–8 PM Ana Cruz Guest · 3 people In 2:05 PM · Out 5:10 PM Checked out',
      'Today 2–8 PM Ana Cruz Guest · 3 people In 2:05 PM · No check-out recorded Ended',
      'Dec 12–16 BuildRight crew Construction · 1 person In Dec 11, 2:05 PM · Out Dec 11, 5:10 PM Valid',
      'Dec 12–16 BuildRight crew Construction · 1 person In Dec 11, 2:05 PM Checked in',
    ]);
    const here = within(screen.getByRole('region', { name: 'Here now' }));
    expect(here.getByRole('link')).toHaveTextContent('Ana Cruz');
    expect(here.getByRole('link')).toHaveTextContent('In 2:05 PM Checked in');
    // One of them came and left, so they are not all to come.
    expect(screen.getByRole('heading', { name: 'Other passes' })).toBeVisible();
  });

  it('says so when there are none', async () => {
    open('/passes', { [ACTIVE]: answer({ ...LIST, total: 0, items: [] }) });

    expect(await screen.findByRole('heading', { name: 'No visitors coming' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Make a pass' })).toHaveAttribute(
      'href',
      '/passes/new',
    );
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
    await user.click(screen.getByRole('button', { name: 'One more' }));
    await user.click(screen.getByRole('button', { name: 'One more' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    // 1:35 PM where the HOA is, so a quarter to 2.
    expect(sentDate('startsAt')).toBe('2026-12-11T13:45');
    expect(screen.getByRole('button', { name: 'Pick when it ends' })).toBeVisible();
    await pickDate(user, 'Ends', '2026-12-11T20:00');
    const ticket = screen.getByRole('region', { name: 'The pass so far' });
    expect(ticket).toHaveTextContent('Ana CruzGuest · 3 people');
    expect(ticket).toHaveTextContent('StartsDec 11, 1:45 PMEndsDec 11, 8 PM');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.type(screen.getByLabelText('Plate number (optional)'), 'ABC 1234');
    await user.type(screen.getByLabelText('Note (optional)'), 'Birthday visit');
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
    expect(screen.getByText(/Your HOA Admin has to approve this pass/)).toBeVisible();
    await user.type(screen.getByLabelText('Visitor’s name'), 'BuildRight crew');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('radio', { name: 'Multi-day (up to 7)' }));
    await pickDate(user, 'Ends', '2026-12-18T09:00');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Create pass' }));

    await waitFor(() => {
      expect(sent[CREATE]).toMatchObject([{ type: 'construction', multiDay: true, people: 1 }]);
    });
  });

  it('ends a day later at most when it is for one visit after all', async () => {
    const { user } = open('/passes/new');
    await user.type(await screen.findByLabelText('Visitor’s name'), 'Ana Cruz');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('radio', { name: 'Multi-day (up to 7)' }));
    await pickDate(user, 'Ends', '2026-12-18T09:00');
    await user.click(screen.getByRole('radio', { name: 'One visit' }));

    expect(sentDate('endsAt')).toBe('2026-12-12T09:00');
  });

  it('asks for the name first, and goes back without losing anything', async () => {
    const { user } = open('/passes/new');
    await user.click(await screen.findByRole('button', { name: 'Next' }));
    expect(screen.getByLabelText('Visitor’s name')).toHaveAccessibleDescription(
      'Enter the name of your visitor.',
    );
    expect(screen.getByLabelText('Visitor’s name')).toHaveFocus();
    await user.keyboard('Ana Cruz{Enter}');
    expect(screen.getByText('Step 2 of 3')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Back' }));

    expect(screen.getByLabelText('Visitor’s name')).toHaveValue('Ana Cruz');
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
    await user.type(await screen.findByLabelText('Visitor’s name'), '?');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await pickDate(user, 'Ends', '2026-12-11T20:00');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.type(screen.getByLabelText('Plate number (optional)'), 'ABC 1234');
    await user.click(screen.getByRole('button', { name: 'Create pass' }));

    await waitFor(() => {
      expect(screen.getByLabelText('Visitor’s name')).toHaveAccessibleDescription(
        'Enter the name of your visitor.',
      );
    });
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('button', { name: /^Ends/ })).toHaveAccessibleDescription(
      'Pick when the visit ends.',
    );
    expect(screen.getByLabelText('Plate number (optional)')).toHaveValue('ABC 1234');
    expect(address()).toBe('/passes/new');
  });
});

describe('one pass', () => {
  it('is a ticket with the visitor, the times and the code', async () => {
    const { user } = open('/passes/7');

    const ticket = within(await screen.findByRole('region', { name: 'Gate pass' }));
    expect(ticket.getByRole('heading', { name: 'Ana Cruz + 2' })).toBeVisible();
    expect(ticket.getByText('Guest · going to Phase 2, Lot 14')).toBeVisible();
    expect(ticket.getByText('2–8 PM')).toBeVisible();
    expect(ticket.getByText('K7Q2 M9XD')).toBeVisible();
    expect(ticket.getByText('Valid')).toBeVisible();
    expect(screen.getByText('Not at the gate yet')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'The visit' }));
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
    const { user } = open('/passes/7', {
      'GET passes/7': answer({ ...DETAILS, multiDay: true, visits }),
    });

    expect(await heading('Checked in')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'The visit' }));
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
    const { user } = open('/passes/7', { 'GET passes/7': answer({ ...DETAILS, status }) });
    await user.click(await screen.findByRole('button', { name: 'The visit' }));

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

describe('a pass that is made again', () => {
  /** December 4, 2 PM to 8 PM where the HOA is. */
  const OLD = {
    ...DETAILS,
    status: 'ended',
    changes: 'none',
    backupCode: null,
    linkToken: null,
    startsAt: '2026-12-04T06:00:00.000Z',
    endsAt: '2026-12-04T12:00:00.000Z',
  };
  const openOld = (more: object = {}) =>
    open('/passes/7', { 'GET passes/7': answer({ ...OLD, ...more }) });

  it('has everything of the old one, and asks only for the day', async () => {
    const { user, sent, address } = openOld();
    await user.click(await screen.findByRole('link', { name: 'Use again' }));

    expect(await screen.findByText('Step 2 of 3')).toBeVisible();
    expect(screen.getByText(/Filled in from the pass of Dec 4, 2–8 PM/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Pick the day' })).toBeVisible();
    await pickDate(user, 'Starts', '2026-12-18');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Create pass' }));

    await waitFor(() => {
      expect(sent[CREATE]).toEqual([
        {
          visitorName: 'Ana Cruz',
          type: 'guest',
          note: 'Birthday visit',
          people: 3,
          plateNumber: 'ABC1234',
          multiDay: false,
          startsAt: '2026-12-18T14:00',
          endsAt: '2026-12-18T20:00',
        },
      ]);
    });
    expect(address()).toBe('/passes/7');
  });

  it('starts now, for as long, when its hours have begun already today', async () => {
    const { user } = openOld({
      startsAt: '2026-12-04T01:00:00.000Z',
      endsAt: '2026-12-04T04:00:00.000Z',
    });
    await user.click(await screen.findByRole('link', { name: 'Use again' }));
    await screen.findByText('Step 2 of 3');
    await pickDate(user, 'Starts', '2026-12-11');

    // It is 1:35 PM there.
    expect(sentDate('startsAt')).toBe('2026-12-11T13:45');
    expect(sentDate('endsAt')).toBe('2026-12-11T16:45');
  });

  it('keeps the name when the member goes back to change it', async () => {
    const { user } = openOld();
    await user.click(await screen.findByRole('link', { name: 'Use again' }));
    await user.click(await screen.findByRole('button', { name: 'Back' }));

    expect(screen.getByLabelText('Visitor’s name')).toHaveValue('Ana Cruz');
  });

  it('has the days and hours of household staff', async () => {
    const { user, sent } = open('/passes/7', {
      'GET passes/7': answer({
        ...OLD,
        type: 'staff',
        people: 1,
        multiDay: true,
        status: 'cancelled',
        workDays: [1, 3],
        workFrom: '08:00',
        workTo: '16:00',
      }),
      'POST lots/14/staff-passes': answer({ id: 7 }),
    });
    await user.click(await screen.findByRole('link', { name: 'Use again' }));
    await user.click(await screen.findByRole('button', { name: 'Send for approval' }));

    await waitFor(() => {
      expect(sent['POST lots/14/staff-passes']).toEqual([
        {
          visitorName: 'Ana Cruz',
          workDays: [1, 3],
          workFrom: '08:00',
          workTo: '16:00',
          months: 6,
        },
      ]);
    });
  });

  it('says so when the old pass is gone', async () => {
    open('/passes/new?again=9', { 'GET passes/9': refused(404, 'not_found', 'Not found') });

    expect(await screen.findByText(/This isn’t here/)).toBeVisible();
    expect(screen.queryByText(/^Step/)).toBeNull();
  });

  it.each([
    ['can still be used', { ...DETAILS }],
    ['was rejected', { ...OLD, status: 'rejected' }],
    ['is for a visitor whose details were erased', { ...OLD, visitorName: 'Visitor' }],
  ])('is not offered for one that %s', async (_, pass) => {
    open('/passes/7', { 'GET passes/7': answer(pass) });

    await screen.findByRole('region', { name: 'Gate pass' });
    expect(screen.queryByRole('link', { name: 'Use again' })).toBeNull();
  });
});
