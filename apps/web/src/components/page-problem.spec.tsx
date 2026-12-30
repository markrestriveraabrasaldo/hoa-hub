import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { apiGet } from '../lib/api-client.ts';
import { createQueryClient } from '../lib/query-client.ts';
import { refused, stubBackend } from '../test/open-app.tsx';
import { Loaded } from './loaded.tsx';
import { PageProblem } from './page-problem.tsx';

const down = refused(500, 'unexpected', 'Something went wrong.');
const starting = () => new Response('<h1>Bad gateway</h1>', { status: 502 });
const people = (name: string) => () => Response.json(name);

function List({ path }: { readonly path: string }) {
  const list = useQuery({
    queryKey: [path],
    queryFn: () => apiGet(path, z.string()),
  });
  return <Loaded query={list}>{(name) => <p>{name}</p>}</Loaded>;
}

function openPage(...paths: string[]) {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <PageProblem>
        {paths.map((path) => (
          <section key={path} aria-label={path}>
            <List path={path} />
          </section>
        ))}
      </PageProblem>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

afterEach(() => {
  vi.useRealTimers();
});

describe('a page where nothing could load', () => {
  it('says it once, and one press loads all of it', async () => {
    const { replies, sent } = stubBackend({ 'GET residents': down, 'GET removed': down });
    const user = openPage('residents', 'removed');

    expect(
      await screen.findByText(/This page could not load. Your information is safe./),
    ).toBeVisible();
    await waitFor(() => {
      expect(screen.getAllByRole('button')).toHaveLength(1);
    });

    replies['GET residents'] = people('Ana Cruz');
    replies['GET removed'] = people('Leo Santos');
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Ana Cruz')).toBeInTheDocument();
    expect(await screen.findByText('Leo Santos')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(sent['GET residents']).toHaveLength(2);
    expect(sent['GET removed']).toHaveLength(2);
  });

  it('keeps the message while it tries again', async () => {
    const { replies } = stubBackend({ 'GET residents': down });
    const user = openPage('residents');
    await screen.findByRole('alert');

    replies['GET residents'] = () => new Promise<Response>(() => undefined);
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('button', { name: 'Trying again…' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('alert')).toBeVisible();
  });
});

it('says it in its place when only a part could not load', async () => {
  stubBackend({ 'GET residents': people('Ana Cruz'), 'GET removed': down });
  openPage('residents', 'removed');

  expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong.');
  expect(screen.getByRole('region', { name: 'removed' })).toContainElement(
    screen.getByRole('alert'),
  );
  expect(screen.getByText('Ana Cruz')).toBeVisible();
});

it('says that there is no connection', async () => {
  stubBackend({});
  openPage('residents');

  expect(
    await screen.findByRole('heading', { name: 'No connection' }, { timeout: 5000 }),
  ).toBeVisible();
  expect(screen.getByRole('button', { name: 'Try again' })).toBeVisible();
});

it('opens by itself once the server has started', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const { replies } = stubBackend({ 'GET residents': starting });
  openPage('residents');
  expect(await screen.findByRole('heading', { name: 'Still starting up' })).toBeVisible();
  expect(screen.queryByRole('button')).toBeNull();

  replies['GET residents'] = people('Ana Cruz');
  await vi.advanceTimersByTimeAsync(6000);

  expect(await screen.findByText('Ana Cruz')).toBeVisible();
});
