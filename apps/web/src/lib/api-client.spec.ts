import { describe, expect, it, vi } from 'vitest';
import { fetchApiStatus } from './api-client.ts';

function stubFetch(answer: () => Promise<Response>): void {
  vi.stubGlobal('fetch', vi.fn(answer));
}

const signal = new AbortController().signal;

describe('fetchApiStatus', () => {
  it('is connected when the backend says it is running', async () => {
    stubFetch(() => Promise.resolve(Response.json({ status: 'ok' })));

    await expect(fetchApiStatus(signal)).resolves.toBe('connected');
    expect(fetch).toHaveBeenCalledWith('/api/health', { signal });
  });

  it('is unreachable when the backend answers with an error', async () => {
    stubFetch(() => Promise.resolve(new Response('', { status: 502 })));

    await expect(fetchApiStatus(signal)).resolves.toBe('unreachable');
  });

  it('is unreachable when the answer is not what the backend sends', async () => {
    stubFetch(() => Promise.resolve(Response.json({ status: 'down' })));

    await expect(fetchApiStatus(signal)).resolves.toBe('unreachable');
  });

  it('is unreachable when there is no connection', async () => {
    stubFetch(() => Promise.reject(new TypeError('Failed to fetch')));

    await expect(fetchApiStatus(signal)).resolves.toBe('unreachable');
  });

  it('passes the cancellation on when the caller cancelled', async () => {
    const controller = new AbortController();
    controller.abort();
    stubFetch(() => Promise.reject(new DOMException('Aborted', 'AbortError')));

    await expect(fetchApiStatus(controller.signal)).rejects.toThrow('Aborted');
  });
});
