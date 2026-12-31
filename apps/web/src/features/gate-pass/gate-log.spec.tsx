import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  answer,
  openApp,
  refused,
  signedInAsAdmin,
  signedInAsGuard,
  signedInAsProductOwner,
  signedInToEstate,
  stubBackend,
} from '../../test/open-app.tsx';
import { localToday } from '../../lib/calendar.ts';

const LOG = 'GET gate-log?page=1&pageSize=50';
const TODAY = 'GET gate-log/today?page=1&pageSize=50';
const ANA = {
  kind: 'visit',
  id: 1,
  visitorName: 'Ana Cruz',
  type: 'guest',
  people: 2,
  plateNumber: 'NAB1234',
  hoaName: 'Maple Grove',
  lotName: 'Phase 6, Lot 14',
  status: 'out',
  events: [
    {
      kind: 'check_in',
      gate: 'East Outer Gate',
      at: '2026-12-10T01:00:00.000Z',
      guard: 'Nilo Garcia',
    },
    { kind: 'check_in', gate: 'South Gate', at: '2026-12-10T01:10:00.000Z', guard: null },
    {
      kind: 'check_out',
      gate: 'South Gate',
      at: '2026-12-10T17:30:00.000Z',
      guard: 'Rico Santos',
    },
  ],
  reason: null,
  note: null,
};
const IVAN = {
  ...ANA,
  kind: 'refused',
  id: 2,
  visitorName: 'Ivan Cruz',
  people: 1,
  plateNumber: null,
  status: null,
  events: [
    { kind: 'refused', gate: 'South Gate', at: '2026-12-10T03:40:00.000Z', guard: 'Rico Santos' },
  ],
  reason: 'other',
  note: 'No work permit',
};
const LITO = {
  ...IVAN,
  kind: 'logbook',
  id: 2,
  visitorName: 'Lito Garcia',
  type: null,
  people: null,
  events: [{ kind: 'check_in', gate: 'South Gate', at: '2026-12-10T01:30:00.000Z', guard: null }],
  reason: null,
  note: null,
};
const page = (items: readonly object[], more: object = {}) =>
  answer({ items, total: items.length, day: '2026-12-10', timeZone: 'Asia/Manila', ...more });
const GATES = answer([
  { id: 1, name: 'East Outer Gate' },
  { id: 2, name: 'South Gate' },
]);
const rowOf = async (name: RegExp, label = 'Gate log') => {
  const list = within(await screen.findByRole('list', { name: label }));
  return list.getAllByRole('listitem').find((row) => name.test(row.textContent));
};

describe('the gate log of an HOA', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-10T12:00:00'), toFake: ['Date'] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const asAdmin = {
    'GET auth/me': signedInAsAdmin,
    'GET pass-approvals?page=1&pageSize=50': answer({
      items: [],
      total: 0,
      timeZone: 'Asia/Manila',
    }),
    'GET gate-log/gates': GATES,
  };

  it('opens from Gate passes, and shows what happened at each gate', async () => {
    stubBackend({ ...asAdmin, [LOG]: page([ANA, IVAN, LITO]) });
    const { user, address } = openApp('/gate-passes');
    await user.click(await screen.findByRole('link', { name: 'Log' }));
    expect(address()).toBe('/gate-passes/log');

    expect(await rowOf(/Ana/)).toHaveTextContent(
      'Ana Cruz + 1Guest · Phase 6, Lot 14 · plate NAB1234Out' +
        'In at East Outer Gate Nilo Garcia 9 AM' +
        'In at South Gate Former guard 9:10 AM' +
        'Out at South Gate Rico Santos Dec 11, 1:30 AM',
    );
    expect(await rowOf(/Ivan/)).toHaveTextContent(
      'Ivan CruzGuest · Phase 6, Lot 14Refused' +
        'Refused at South Gate Rico Santos 11:40 AMOther: No work permit',
    );
    expect(await rowOf(/Lito/)).toHaveTextContent(
      'Lito GarciaPhase 6, Lot 14From logbookIn at South Gate 9:30 AM',
    );
    expect(
      screen.getByRole('button', { name: 'Thursday, December 10, 2026, pick another day' }),
    ).toHaveTextContent('3 visits');
    expect(screen.getByRole('link', { name: 'Add logbook visit' })).toHaveAttribute(
      'href',
      '/logbook',
    );
  });

  it('says who is inside, and who left without a check-out', async () => {
    stubBackend({
      ...asAdmin,
      [LOG]: page([
        { ...ANA, status: 'in' },
        { ...ANA, id: 9, visitorName: 'Eva Tan', status: 'no_check_out' },
      ]),
    });
    openApp('/gate-passes/log');
    expect(await rowOf(/Ana/)).toHaveTextContent(/Inside/);
    expect(await rowOf(/Eva/)).toHaveTextContent(/No check-out/);
  });

  it('shows one day or one gate', async () => {
    const { sent } = stubBackend({
      ...asAdmin,
      [LOG]: page([ANA]),
      [`${LOG}&day=2026-12-09`]: page([ANA], { day: '2026-12-09' }),
      [`${LOG}&day=2026-12-09&gateId=2`]: page([], { day: '2026-12-09' }),
      [`${LOG}&day=2026-12-04&gateId=2`]: page([IVAN], { day: '2026-12-04' }),
    });
    const { user } = openApp('/gate-passes/log');
    await rowOf(/Ana/);
    await user.click(screen.getByRole('button', { name: 'Day before' }));
    await rowOf(/Ana/);
    await user.click(await screen.findByLabelText('South Gate'));
    expect(await screen.findByText('No visitors on this day.')).toBeVisible();
    expect(screen.queryByText(/Ana Cruz/)).toBeNull();
    // Any day behind the leaf, but none that is still to come.
    await user.click(screen.getByRole('button', { name: /^Wednesday, December 9/ }));
    expect(screen.getByRole('button', { name: /^\w+, December 31, 2026$/ })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Friday, December 4, 2026' }));
    expect(await rowOf(/Ivan/)).toBeVisible();
    expect(Object.keys(sent).filter((key) => key.startsWith('GET gate-log?'))).toHaveLength(4);
  });

  it('has no day after today', async () => {
    const { sent } = stubBackend({ ...asAdmin, [LOG]: page([ANA], { day: localToday() }) });
    const { user } = openApp('/gate-passes/log');
    await rowOf(/Ana/);
    const after = screen.getByRole('button', { name: 'Day after' });
    expect(after).toHaveAttribute('aria-disabled', 'true');
    await user.click(after);
    expect(screen.getByText('Today')).toBeVisible();
    expect(Object.keys(sent).filter((key) => key.startsWith('GET gate-log?'))).toEqual([LOG]);
  });

  it('has a list of gates when there are too many to stand beside each other', async () => {
    stubBackend({
      ...asAdmin,
      'GET gate-log/gates': answer(
        ['A', 'B', 'C', 'D', 'E', 'F'].map((name, id) => ({ id, name: `Gate ${name}` })),
      ),
      [LOG]: page([ANA]),
      [`${LOG}&gateId=5`]: page([IVAN]),
    });
    const { user } = openApp('/gate-passes/log');
    await user.selectOptions(await screen.findByLabelText('Gate'), 'Gate F');
    expect(await rowOf(/Ivan/)).toBeVisible();
  });
});

it('shows an Estate Admin which HOA a visitor went to', async () => {
  stubBackend({
    'GET auth/me': signedInToEstate('estate_admin'),
    'GET gate-log/gates': GATES,
    [LOG]: page([ANA]),
  });
  openApp('/gate-log');
  expect(await rowOf(/Ana/)).toHaveTextContent('Guest · Maple Grove, Phase 6, Lot 14');
  expect(screen.getByText('Visits at the estate’s gates only.')).toBeVisible();
});

describe('the day of a guard', () => {
  it('shows who came and left at the gate where they are', async () => {
    stubBackend({
      'GET auth/me': signedInAsGuard,
      [TODAY]: page([ANA, { ...ANA, id: 9, visitorName: 'Eva Tan', status: 'in' }, IVAN, LITO], {
        gate: 'South Gate',
        checkedIn: 18,
        checkedOut: 11,
      }),
    });
    openApp('/today');
    expect(await rowOf(/Ana/, 'Went out')).toHaveTextContent('In 9:10 AM · Former guard');
    // Who is still inside comes first.
    expect(screen.getAllByRole('heading', { level: 2 }).map((part) => part.textContent)).toEqual([
      'Still inside',
      'Went out',
      'Sent away',
      'From the paper logbook',
    ]);
    expect(await rowOf(/Eva/, 'Still inside')).toBeVisible();
    expect(await rowOf(/Ivan/, 'Sent away')).toHaveTextContent('Other: No work permit');
    expect(await rowOf(/Lito/, 'From the paper logbook')).toBeVisible();
    expect(screen.getByText('checked in').parentElement).toHaveTextContent('18');
    expect(screen.getByText('checked out').parentElement).toHaveTextContent('11');
    expect(screen.getByRole('banner')).toHaveTextContent('South GateToday');
    expect(screen.getByRole('link', { name: 'Today' })).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByRole('button', { name: /^Day/ })).toBeNull();
  });

  it('asks for a gate first', async () => {
    stubBackend({
      'GET auth/me': signedInAsGuard,
      [TODAY]: refused(403, 'not_on_duty', 'Choose your gate first.'),
    });
    openApp('/today');
    expect(await screen.findByText(/Choose the gate you are on duty at first/)).toBeVisible();
  });

  it('keeps nothing on the phone', async () => {
    const { replies } = stubBackend({
      'GET auth/me': signedInAsGuard,
      'GET gate-duty': answer({ gateId: null, gates: [] }),
      [TODAY]: page([ANA], { gate: 'South Gate', checkedIn: 1, checkedOut: 1 }),
    });
    const { user } = openApp('/today');
    await rowOf(/Ana/, 'Went out');
    await user.click(screen.getByRole('link', { name: 'Gate' }));
    await screen.findByRole('heading', { name: 'Which gate are you at?' });
    replies[TODAY] = refused(500, 'unexpected', 'Something went wrong.');
    await user.click(screen.getByRole('link', { name: 'Today' }));
    expect(await screen.findByText(/This page could not load/)).toBeVisible();
    expect(screen.queryByText(/Ana Cruz/)).toBeNull();
    expect(localStorage).toHaveLength(0);
    expect(sessionStorage).toHaveLength(0);
  });
});

it('is in the support view, and loads once, because each look is recorded', async () => {
  const path = 'GET hoas/1/gate-log?page=1&pageSize=50';
  const { sent } = stubBackend({
    'GET auth/me': signedInAsProductOwner,
    'GET hoas/1': answer({ name: 'Greenfield Village' }),
    [path]: page([ANA]),
  });
  openApp('/hoas/1/support/gate-log');
  expect(await rowOf(/Ana/)).toBeVisible();
  expect(screen.getByText(/recorded in this HOA’s audit trail/)).toBeVisible();
  expect(screen.queryByRole('group', { name: 'Gate' })).toBeNull();
  expect(sent[path]).toHaveLength(1);
});
