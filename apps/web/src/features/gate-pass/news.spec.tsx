import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  answer,
  done,
  openApp,
  signedIn,
  signedInAsAdmin,
  signedInAsGuard,
  signedInToEstate,
  stubBackend,
} from '../../test/open-app.tsx';

const NEWS = 'GET notifications?page=1&pageSize=50';
const ANA = {
  id: 1,
  isNew: false,
  kind: 'checked_in',
  at: '2026-12-11T06:14:00.000Z',
  gate: 'East Outer Gate',
  guard: null,
  passId: 7,
  visitorName: 'Ana Cruz',
  people: 2,
  reason: null,
  note: null,
  rejectionReason: null,
};
const PAUSED = {
  ...ANA,
  id: 9,
  kind: 'scans_paused',
  guard: 'Nilo Garcia',
  passId: null,
  visitorName: null,
  people: null,
};
const page = (items: readonly object[]) =>
  answer({ items, total: items.length, timeZone: 'Asia/Manila' });
const rowsOf = async (name: string) =>
  within(await screen.findByRole('list', { name }))
    .getAllByRole('listitem')
    .map((row) => row.textContent);
const marksOf = async (name: string) => (await rowsOf(name)).map((row) => row.includes('New'));

describe('the notifications', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-11T08:00:00.000Z'), toFake: ['Date'] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('say what happened today and before, and lead to the pass', async () => {
    stubBackend({
      'GET auth/me': signedIn,
      [NEWS]: page([
        ANA,
        { ...ANA, id: 2, kind: 'checked_out', gate: 'North Gate', at: '2026-12-10T16:00:00.000Z' },
        { ...ANA, id: 3, kind: 'entry_refused', reason: 'no_id', at: '2026-12-10T15:59:00.000Z' },
        {
          ...ANA,
          id: 4,
          kind: 'entry_refused',
          reason: 'other',
          note: 'No boots',
          at: '2026-12-09T02:00:00.000Z',
        },
        { ...ANA, id: 5, kind: 'pass_approved', at: '2026-12-08T02:00:00.000Z' },
        {
          ...ANA,
          id: 6,
          kind: 'pass_rejected',
          rejectionReason: 'No permit',
          at: '2026-12-07T02:00:00.000Z',
        },
        { ...ANA, id: 8, kind: 'pass_not_approved', at: '2026-12-06T02:00:00.000Z' },
      ]),
    });
    openApp('/notifications');

    expect(await rowsOf('Today')).toEqual([
      '2:14 PM Ana Cruz East Outer Gate · 2 people In',
      '12:00 AM Ana Cruz North Gate · 2 people Out',
    ]);
    expect(await rowsOf('Yesterday')).toEqual([
      '11:59 PM Ana Cruz East Outer Gate · No ID Refused',
    ]);
    expect(await rowsOf('Dec 9, 2026')).toEqual([
      '10:00 AM Ana Cruz East Outer Gate · No boots Refused',
    ]);
    expect(await rowsOf('Dec 8, 2026')).toEqual([
      '10:00 AM Ana Cruz Gate pass · 2 people Approved',
    ]);
    expect(await rowsOf('Dec 7, 2026')).toEqual([
      '10:00 AM Ana Cruz Gate pass · No permit Rejected',
    ]);
    expect(await rowsOf('Dec 6, 2026')).toEqual([
      '10:00 AM Ana Cruz Gate pass · Not approved in time Expired',
    ]);
    expect(
      screen.getAllByRole('heading', { level: 2 }).map(({ textContent }) => textContent),
    ).toEqual(['Today', 'Yesterday', 'Dec 9, 2026', 'Dec 8, 2026', 'Dec 7, 2026', 'Dec 6, 2026']);
    expect(
      screen.getByRole('link', {
        name: 'Ana Cruz checked in at East Outer Gate, 2 people, 2:14 PM',
      }),
    ).toHaveAttribute('href', '/passes/7');
    // Read aloud, each is a sentence.
    for (const sentence of [
      'Ana Cruz checked out at North Gate, 2 people, 12 AM',
      'Ana Cruz was refused at East Outer Gate, No boots, 10 AM',
      'The pass of Ana Cruz was approved, 2 people, 10 AM',
      'The pass of Ana Cruz was rejected, No permit, 10 AM',
      'The pass of Ana Cruz expired, Not approved in time, 10 AM',
    ]) {
      expect(screen.getByRole('link', { name: sentence })).toBeVisible();
    }
    expect(
      screen.getByText('We also email you, except when household staff come and go.'),
    ).toBeVisible();
  });

  it('mark in red only what went wrong, and have no name once it is erased', async () => {
    const kinds = [
      'checked_in',
      'checked_out',
      'pass_approved',
      'entry_refused',
      'pass_rejected',
      'pass_not_approved',
      'scans_paused',
    ];
    stubBackend({
      'GET auth/me': signedIn,
      [NEWS]: page(kinds.map((kind, id) => ({ ...ANA, id, kind, visitorName: null }))),
    });
    openApp('/notifications');

    const list = await screen.findByRole('list', { name: 'Today' });
    const stubs = within(list).getAllByRole('link');
    expect(stubs.map(({ className }) => className.includes('problem'))).toEqual([
      false,
      false,
      false,
      true,
      true,
      true,
      true,
    ]);
    expect(stubs[0]).toHaveTextContent('Your visitor');
    expect(stubs[0]).toHaveAccessibleName(/^Your visitor checked in/);
  });

  it('open from the bell on the pages of a member', async () => {
    stubBackend({ 'GET auth/me': signedIn, [NEWS]: page([]) });
    for (const address of ['/passes', '/bills']) {
      const app = openApp(address);
      await app.user.click(await screen.findByRole('link', { name: 'Notifications' }));
      expect(await screen.findByText('Nothing yet.')).toBeVisible();
      expect(app.address()).toBe('/notifications');
      app.close();
    }
  });

  it('are in the menu of the admins, about their gates', async () => {
    for (const me of [signedInAsAdmin, signedInToEstate('estate_admin')]) {
      stubBackend({ 'GET auth/me': me, [NEWS]: page([PAUSED, ANA]) });
      const app = openApp('/notifications');
      expect(await rowsOf('Today')).toEqual([
        '2:14 PM Scanning paused East Outer Gate · Nilo Garcia tried too many wrong codes Paused',
        '2:14 PM Ana Cruz East Outer Gate · 2 people In',
      ]);
      expect(screen.queryByRole('link', { name: /paused/ })).toBeNull();
      expect(
        screen.getByRole('link', {
          name: 'Ana Cruz checked in at East Outer Gate, 2 people, 2:14 PM',
        }),
      ).toHaveAttribute('href', '/gate-passes/7');
      expect(screen.getByRole('link', { name: 'Notifications' })).toHaveAttribute(
        'aria-current',
        'page',
      );
      app.close();
    }
  });

  it('say what happened to payments, refunds and bills, and lead there', async () => {
    const money = { isNew: false, at: ANA.at, currency: 'PHP', amount: 150_000 };
    stubBackend({
      'GET auth/me': signedIn,
      [NEWS]: page([
        { ...money, id: 7, kind: 'payment_approved', paymentId: 5, claimed: 150_000 },
        {
          ...money,
          id: 6,
          kind: 'payment_approved',
          paymentId: 4,
          amount: 100_000,
          claimed: 150_000,
        },
        { ...money, id: 5, kind: 'payment_rejected', paymentId: 3 },
        { ...money, id: 4, kind: 'payment_reversed', paymentId: 5 },
        { ...money, id: 3, kind: 'refund_recorded' },
        { ...money, id: 2, kind: 'refund_reversed' },
        { ...money, id: 1, kind: 'bills_overdue', bills: 1, dueOn: '2026-11-15' },
        { ...money, id: 0, kind: 'bills_overdue', bills: 2, dueOn: '2026-11-15' },
      ]),
    });
    openApp('/notifications');

    expect(await rowsOf('Today')).toEqual([
      '2:14 PM Payment ₱1,500.00 Approved',
      '2:14 PM Payment ₱1,000.00 · you sent in ₱1,500.00 Approved',
      '2:14 PM Payment ₱1,500.00 Rejected',
      '2:14 PM Payment ₱1,500.00 Reversed',
      '2:14 PM Refund ₱1,500.00 Sent',
      '2:14 PM Refund ₱1,500.00 Reversed',
      '2:14 PM Overdue bill ₱1,500.00 · was due Nov 15 Overdue',
      '2:14 PM 2 overdue bills ₱1,500.00 · the first was due Nov 15 Overdue',
    ]);
    for (const [name, to] of [
      ['Your payment of ₱1,500.00 was approved, 2:14 PM', '/bills/payments/5'],
      ['Your payment of ₱1,500.00 was rejected, 2:14 PM', '/bills/payments/3'],
      ['Your refund of ₱1,500.00 was sent, 2:14 PM', '/bills/payments'],
      ['2 overdue bills, ₱1,500.00, was due Nov 15, 2:14 PM', '/bills'],
    ] as const) {
      expect(screen.getByRole('link', { name })).toHaveAttribute('href', to);
    }
  });

  it('An important change: says that the privacy policy and the terms changed, and leads to the policy', async () => {
    stubBackend({
      'GET auth/me': signedIn,
      [NEWS]: page([{ id: 4, isNew: true, kind: 'pages_changed', at: ANA.at }]),
    });
    openApp('/notifications');

    expect(await rowsOf('Today')).toEqual([
      '2:14 PM New Privacy policy and terms Read what is new Changed',
    ]);
    expect(
      screen.getByRole('link', {
        name: 'New, The privacy policy and the terms were changed, 2:14 PM',
      }),
    ).toHaveAttribute('href', '/privacy');
  });

  it('New post: has the title of an announcement, says when it is Important, and leads to the post', async () => {
    stubBackend({
      'GET auth/me': signedIn,
      [NEWS]: page([
        {
          id: 6,
          isNew: true,
          kind: 'announcement',
          at: ANA.at,
          announcementId: 4,
          title: 'No water on Saturday',
          isImportant: true,
        },
        {
          id: 5,
          isNew: false,
          kind: 'announcement',
          at: ANA.at,
          announcementId: 3,
          title: 'The pool is closed',
          isImportant: false,
        },
      ]),
    });
    openApp('/notifications');

    expect(await rowsOf('Today')).toEqual([
      '2:14 PM New No water on Saturday Announcement · Important News',
      '2:14 PM The pool is closed Announcement News',
    ]);
    expect(
      screen.getByRole('link', {
        name: 'New, Important announcement: No water on Saturday, 2:14 PM',
      }),
    ).toHaveAttribute('href', '/announcements/4');
    expect(
      screen.getByRole('link', { name: 'Announcement: The pool is closed, 2:14 PM' }),
    ).toHaveAttribute('href', '/announcements/3');
  });

  it('are marked as new until the person has opened them', async () => {
    const backend = stubBackend({
      'GET auth/me': signedIn,
      'GET notifications/new-count': answer({ count: 2 }),
      'POST notifications/seen': () => {
        backend.replies['GET notifications/new-count'] = answer({ count: 0 });
        return done();
      },
      [NEWS]: page([{ ...ANA, id: 12, isNew: true }, { ...ANA, id: 11, isNew: true }, ANA]),
    });
    const app = openApp('/bills');
    await app.user.click(await screen.findByRole('link', { name: 'Notifications, 2 new' }));

    expect(await marksOf('Today')).toEqual([true, true, false]);
    expect(screen.getAllByRole('link', { name: /^New, Ana Cruz checked in/ })).toHaveLength(2);
    await waitFor(() => {
      expect(backend.sent['GET notifications/new-count']).toHaveLength(2);
    });
    // Once, up to the newest of them, and the marks are still there to read.
    expect(backend.sent['POST notifications/seen']).toEqual([{ upToId: 12 }]);
    expect(await marksOf('Today')).toEqual([true, true, false]);

    await app.user.click(screen.getByRole('link', { name: 'Back to passes' }));
    expect(await screen.findByRole('link', { name: 'Notifications' })).toBeVisible();
  });

  it('are counted in the menu of the admins, and on More', async () => {
    for (const me of [signedInAsAdmin, signedInToEstate('estate_admin')]) {
      stubBackend({ 'GET auth/me': me, 'GET notifications/new-count': answer({ count: 120 }) });
      const app = openApp('/audit-trail');
      expect(await screen.findByRole('link', { name: 'Notifications, 120 new' })).toHaveTextContent(
        'Notifications99+',
      );
      expect(screen.getByRole('button', { name: 'More, 120 new' })).toHaveTextContent('More99+');
      app.close();
    }
  });

  it('are not for a guard', async () => {
    stubBackend({
      'GET auth/me': signedInAsGuard,
      'GET gate-duty': answer({ gateId: null, gates: [] }),
    });
    openApp('/notifications');
    expect(await screen.findByRole('heading', { name: 'Which gate are you at?' })).toBeVisible();
  });
});
