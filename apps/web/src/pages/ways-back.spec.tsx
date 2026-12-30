import { screen, waitFor } from '@testing-library/react';
import { expect, it } from 'vitest';
import {
  notSignedIn,
  openApp,
  signedIn,
  signedInAsAdmin,
  signedInAsProductOwner,
  signedInToEstate,
  stubBackend,
} from '../test/open-app.tsx';

// Nothing but the person loads here, as with a lost connection: the way back has to be there too.
it.each([
  ['/forgot-password', notSignedIn, 'Back to sign in', '/sign-in'],
  ['/hoas/new', signedInAsProductOwner, 'Back to all HOAs', '/hoas'],
  ['/hoas/3', signedInAsProductOwner, 'Back to all HOAs', '/hoas'],
  ['/hoas/3/support', signedInAsProductOwner, 'Back to the HOA', '/hoas/3'],
  ['/gate-passes/lots/14', signedInAsAdmin, 'Back to all gate passes', '/gate-passes'],
  ['/gate-passes/lots/14/new', signedInAsAdmin, 'Back to the lot', '/gate-passes/lots/14'],
  ['/dues/lots/14', signedInAsAdmin, 'Back to all lots', '/dues'],
  ['/payments/7', signedInAsAdmin, 'Back to payments to review', '/payments'],
  ['/map/edit', signedInAsAdmin, 'Back to the map', '/map'],
  ['/logbook', signedInAsAdmin, 'Back to the gate log', '/gate-passes/log'],
  ['/logbook', signedInToEstate('estate_admin'), 'Back to the gate log', '/gate-log'],
  ['/passes/new', signedIn, 'Back to passes', '/passes'],
  ['/passes/7', signedIn, 'Back to passes', '/passes'],
  ['/notifications', signedIn, 'Back to passes', '/passes'],
  ['/bills/pay', signedIn, 'Back to bills', '/bills'],
  ['/bills/payments/7', signedIn, 'Back to your payments', '/bills/payments'],
  ['/bills/payments/7/edit', signedIn, 'Back to the payment', '/bills/payments/7'],
])('says on %s where it goes back to', async (address, me, name, to) => {
  stubBackend({ 'GET auth/me': me });
  openApp(address);

  // The page may have to load itself first, and the gate log depends on who is signed in.
  await waitFor(() => {
    expect(screen.getByRole('link', { name })).toHaveAttribute('href', to);
  });
});

it('has no way back on a page of the menu', async () => {
  stubBackend({ 'GET auth/me': signedInAsProductOwner });
  openApp('/hoas');

  expect(await screen.findByRole('heading', { level: 1, name: 'HOAs' })).toBeVisible();
  expect(screen.queryByRole('link', { name: /^Back to/ })).toBeNull();
});

it('opens no HOA for someone who is not a Product Owner', async () => {
  const { sent } = stubBackend({ 'GET auth/me': signedInAsAdmin });
  const { address } = openApp('/hoas/3');

  await waitFor(() => {
    expect(address()).not.toBe('/hoas/3');
  });
  expect(sent['GET hoas/3']).toBeUndefined();
});
