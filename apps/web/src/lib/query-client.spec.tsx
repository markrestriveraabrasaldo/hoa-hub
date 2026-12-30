import { onlineManager, QueryClientProvider, useMutation, useQuery } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Loaded } from '../components/loaded.tsx';
import { Warning } from '../components/slip.tsx';
import { ApiError, apiGet, apiPost } from './api-client.ts';
import { z } from 'zod';
import { createQueryClient } from './query-client.ts';

function Bills() {
  const bills = useQuery({ queryKey: ['bills'], queryFn: () => apiGet('bills', z.string()) });
  return <Loaded query={bills}>{(text) => <p>{text}</p>}</Loaded>;
}

function Pay() {
  const pay = useMutation({ mutationFn: () => apiPost('payments') });
  return (
    <>
      {pay.error === null ? null : <Warning>{pay.error.message}</Warning>}
      <button
        onClick={() => {
          pay.mutate();
        }}
      >
        Pay
      </button>
    </>
  );
}

function Form({ message }: { readonly message: string }) {
  const save = useMutation({
    mutationFn: () => Promise.reject(new ApiError('unexpected', message)),
  });
  return (
    <>
      <Warning>This was here before.</Warning>
      {save.error === null ? null : <Warning>{save.error.message}</Warning>}
      <button
        onClick={() => {
          save.mutate();
        }}
      >
        Save
      </button>
    </>
  );
}

describe('without a connection', () => {
  const send = vi.fn<() => Promise<Response>>(() =>
    Promise.reject(new TypeError('Failed to fetch')),
  );

  beforeEach(() => {
    send.mockClear();
    vi.stubGlobal('fetch', send);
    onlineManager.setOnline(false);
  });
  afterEach(() => {
    onlineManager.setOnline(true);
  });

  it('a page says so instead of loading for ever', async () => {
    render(<Bills />, { wrapper });

    // It asks three times first.
    expect(await screen.findByRole('alert', {}, { timeout: 5000 })).toHaveTextContent(
      'No connection. Check your internet and try again.',
    );
  });

  it('a button says so at once, and sends nothing when the connection returns', async () => {
    const scrolledTo = watchScrolling();
    render(<Pay />, { wrapper });

    await userEvent.click(screen.getByRole('button', { name: 'Pay' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No connection. Check your internet and try again.',
    );
    await waitFor(() => {
      expect(scrolledTo).toHaveLength(1);
    });

    onlineManager.setOnline(true);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(send).toHaveBeenCalledOnce();
  });
});

describe('when a page can’t be shown', () => {
  it.each(['not_found', 'not_allowed'])('does not offer to try again: %s', async (code) => {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(Response.json({ code, message: 'You can’t see this.' }, { status: 404 })),
    );
    render(<Bills />, { wrapper });

    expect(await screen.findByRole('alert')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });
});

describe('when something that was sent goes wrong', () => {
  it('brings the new message into view, and leaves the keyboard on the button', async () => {
    const scrolledTo = watchScrolling();
    render(<Form message="It did not work." />, { wrapper });

    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(scrolledTo).toEqual(['Check. It did not work.']);
    });
    expect(screen.getByRole('button', { name: 'Save' })).toHaveFocus();
  });
});

function wrapper({ children }: { readonly children: React.ReactNode }) {
  return <QueryClientProvider client={createQueryClient()}>{children}</QueryClientProvider>;
}

/** The words of everything that is brought into view from now on. */
function watchScrolling(): (string | null)[] {
  const scrolledTo: (string | null)[] = [];
  vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function (this: Element) {
    scrolledTo.push(this.textContent);
  });
  return scrolledTo;
}
