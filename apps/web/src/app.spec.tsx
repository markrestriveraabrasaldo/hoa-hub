import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { App } from './app.tsx';

describe('the setup page', () => {
  it('says it is checking, then that the backend is connected', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(Response.json({ status: 'ok' }))),
    );

    render(<App />);

    expect(screen.getByRole('heading', { level: 1, name: 'HOA Hub' })).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('Checking the backend');
    expect(await screen.findByText('Connected to the backend')).toBeVisible();
  });

  it('says so when the backend cannot be reached', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
    );

    render(<App />);

    expect(await screen.findByText('Cannot reach the backend')).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('Cannot reach the backend');
  });
});
