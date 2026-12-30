import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { openApp, signedIn, stubBackend } from '../test/open-app.tsx';
import { ProblemPage } from './problem-page.tsx';

vi.mock('../features/payments/payments-api.ts', async (original) => ({
  ...(await original<object>()),
  // Read while the page draws, so it breaks.
  fetchOwnBills: () => Promise.resolve({ lot: null }),
}));

beforeEach(() => {
  // React and the router write what a page threw to the console.
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
});

it('says that a page broke, and leaves the tabs to go somewhere else', async () => {
  stubBackend({ 'GET auth/me': signedIn });
  openApp('/bills');

  expect(await screen.findByRole('heading', { name: 'This page stopped working' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Open it again' })).toBeVisible();
  expect(screen.getByRole('link', { name: 'Passes' })).toBeVisible();
});

it('stands by itself for someone who is not signed in', async () => {
  const router = createMemoryRouter([
    { path: '/', loader: () => Promise.reject(new Error('broken')), errorElement: <ProblemPage /> },
  ]);
  render(<RouterProvider router={router} />);

  expect(await screen.findByRole('heading', { name: 'This page stopped working' })).toBeVisible();
});

it('says that an address is not there, with a way to the first page', async () => {
  stubBackend({});
  openApp('/nothing-here');

  expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeVisible();
  expect(screen.getByRole('link', { name: /Go to the first page/ })).toHaveAttribute('href', '/');
});
