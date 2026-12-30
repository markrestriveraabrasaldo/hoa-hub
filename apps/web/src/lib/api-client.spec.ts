import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { apiGet, apiPost } from './api-client.ts';

function stubFetch(answer: () => Promise<Response>): void {
  vi.stubGlobal('fetch', vi.fn<() => Promise<Response>>(answer));
}

const thing = z.object({ name: z.string() });

describe('the API client', () => {
  it('loads data from the backend and checks its shape', async () => {
    stubFetch(() => Promise.resolve(Response.json({ name: 'Lot 14' })));

    await expect(apiGet('things', thing)).resolves.toEqual({ name: 'Lot 14' });
    expect(fetch).toHaveBeenCalledWith('/api/things', {});
  });

  it('refuses data that is not what was expected', async () => {
    stubFetch(() => Promise.resolve(Response.json({ name: 14 })));

    await expect(apiGet('things', thing)).rejects.toThrow('expected string');
  });

  it('sends a body as JSON', async () => {
    stubFetch(() => Promise.resolve(new Response(null, { status: 204 })));

    await apiPost('things', { name: 'Lot 14' });

    expect(fetch).toHaveBeenCalledWith('/api/things', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"name":"Lot 14"}',
    });
  });

  it("passes on the backend's code, message and field problems", async () => {
    const fields = [{ field: 'email', message: 'Enter a valid email address.' }];
    stubFetch(() =>
      Promise.resolve(
        Response.json({ code: 'invalid_input', message: 'Check it.', fields }, { status: 400 }),
      ),
    );

    await expect(apiPost('things')).rejects.toMatchObject({
      code: 'invalid_input',
      message: 'Check it.',
      fields,
    });
  });

  it('gives a plain message when the answer is not from the backend', async () => {
    stubFetch(() => Promise.resolve(new Response('<h1>Bad gateway</h1>', { status: 502 })));

    await expect(apiPost('things')).rejects.toMatchObject({
      code: 'no_answer',
      message: 'The app is not answering. Wait a minute and try again.',
    });
  });

  it('does not say to wait when waiting would not help', async () => {
    stubFetch(() => Promise.resolve(new Response('<h1>Too large</h1>', { status: 413 })));

    await expect(apiPost('things')).rejects.toMatchObject({ code: 'unexpected' });
  });

  it('says so when there is no connection', async () => {
    stubFetch(() => Promise.reject(new TypeError('Failed to fetch')));

    await expect(apiPost('things')).rejects.toMatchObject({ code: 'no_connection' });
  });

  it('passes a cancellation on when the caller cancelled', async () => {
    const controller = new AbortController();
    controller.abort();
    stubFetch(() => Promise.reject(new DOMException('Aborted', 'AbortError')));

    await expect(apiGet('things', thing, controller.signal)).rejects.toThrow('Aborted');
  });
});
