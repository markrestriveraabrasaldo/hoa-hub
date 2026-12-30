import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  answer,
  done,
  openApp,
  signedIn,
  signedInAsAdmin,
  stubBackend,
} from '../../test/open-app.tsx';

const COUNTS = 'GET waiting-counts';
const REQUESTS = 'GET member-requests?page=1&pageSize=50';
const NENA = {
  id: 5,
  name: 'Nena Flores',
  email: 'nena.flores@hoa-hub.test',
  lotName: 'Phase 2, Lot 16',
  residency: 'tenant',
  requestedAt: '2026-12-30T02:00:00.000Z',
  lotMemberCount: 0,
  reminded: false,
  removedBefore: false,
};

/** The what-to-do-next spec, "Numbers in the menu of an HOA Admin". */
describe('the numbers in the menu of an HOA Admin', () => {
  it('go down after a decision', async () => {
    const { replies } = stubBackend({
      'GET auth/me': signedInAsAdmin,
      [COUNTS]: answer({ requests: 1, payments: 3, passes: 0 }),
      [REQUESTS]: answer({ total: 1, items: [NENA] }),
      'POST member-requests/5/approve': done,
    });
    const { user } = openApp('/requests');
    expect(await screen.findByRole('link', { name: 'Join requests, 1 waiting' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Payments, 3 waiting' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Gate passes' })).toBeVisible();

    await user.click(await screen.findByRole('button', { name: /Nena Flores/ }));
    replies[COUNTS] = answer({ requests: 0, payments: 3, passes: 0 });
    replies[REQUESTS] = answer({ total: 0, items: [] });
    await user.click(screen.getByRole('button', { name: 'Approve' }));

    expect(await screen.findByRole('link', { name: 'Join requests' })).toBeVisible();
  });

  it('are left out when they could not load, and the menu still works', async () => {
    stubBackend({
      'GET auth/me': signedInAsAdmin,
      [REQUESTS]: answer({ total: 0, items: [] }),
    });
    openApp('/requests');

    expect(await screen.findByRole('link', { name: 'Join requests' })).toBeVisible();
  });

  it('are not asked for by a member', async () => {
    const { sent } = stubBackend({ 'GET auth/me': signedIn });
    openApp('/account');

    await screen.findByRole('link', { name: 'Bills' });
    expect(Object.keys(sent)).not.toContain(COUNTS);
  });
});
