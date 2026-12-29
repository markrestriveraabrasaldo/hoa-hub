import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  answer,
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
      'Ana Cruz checked in at East Outer Gate 2 people · 2:14 PM',
      'Ana Cruz checked out at North Gate 2 people · 12 AM',
    ]);
    expect(await rowsOf('Earlier')).toEqual([
      'Ana Cruz was refused at East Outer Gate No ID · Dec 10, 11:59 PM',
      'Ana Cruz was refused at East Outer Gate No boots · Dec 9, 10 AM',
      'The pass of Ana Cruz was approved 2 people · Dec 8, 10 AM',
      'The pass of Ana Cruz was rejected No permit · Dec 7, 10 AM',
      'The pass of Ana Cruz was not approved in time 2 people · Dec 6, 10 AM',
    ]);
    expect(screen.getByRole('link', { name: /checked in/ })).toHaveAttribute('href', '/passes/7');
    expect(screen.getByText('We also email you each of these.')).toBeVisible();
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
        'Scanning was paused at East Outer Gate Nilo Garcia tried too many wrong codes · 2:14 PM',
        'Ana Cruz checked in at East Outer Gate 2 people · 2:14 PM',
      ]);
      expect(screen.queryByRole('link', { name: /paused/ })).toBeNull();
      expect(screen.getByRole('link', { name: /checked in/ })).toHaveAttribute(
        'href',
        '/gate-passes/7',
      );
      expect(screen.getByRole('link', { name: 'Notifications' })).toHaveAttribute(
        'aria-current',
        'page',
      );
      app.close();
    }
  });

  it('are not for a guard', async () => {
    stubBackend({
      'GET auth/me': signedInAsGuard,
      'GET gate-duty': answer({ gateId: null, gates: [] }),
    });
    openApp('/notifications');
    expect(await screen.findByRole('heading', { name: 'Choose your gate' })).toBeVisible();
  });
});
