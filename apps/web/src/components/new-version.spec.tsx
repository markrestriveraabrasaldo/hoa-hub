import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NewVersion } from './new-version.tsx';

class FakeWorker extends EventTarget {
  readonly postMessage = vi.fn<(message: unknown) => void>();
}

class FakeRegistration extends EventTarget {
  installing: FakeWorker | null = null;
  waiting: FakeWorker | null = null;
  readonly update = vi.fn<() => Promise<void>>().mockResolvedValue();
}

const TEXT = /A new version of HOA Hub is ready/;

async function open(): Promise<void> {
  render(<NewVersion />);
  await act(() => navigator.serviceWorker.ready);
}

describe('the message about a new version', () => {
  let registration: FakeRegistration;
  const reload = vi.fn<() => void>();

  /** What the browser does when it has loaded a newer version. */
  function arrive(worker: FakeWorker): void {
    registration.installing = worker;
    registration.dispatchEvent(new Event('updatefound'));
    registration.installing = null;
    registration.waiting = worker;
    act(() => {
      worker.dispatchEvent(new Event('statechange'));
    });
  }

  beforeEach(() => {
    registration = new FakeRegistration();
    reload.mockClear();
    vi.stubGlobal('location', { reload });
    const container = Object.assign(new EventTarget(), { ready: Promise.resolve(registration) });
    vi.stubGlobal('navigator', Object.create(navigator, { serviceWorker: { value: container } }));
  });

  it('says nothing while this is the newest version', async () => {
    await open();

    expect(screen.queryByText(TEXT)).not.toBeInTheDocument();
  });

  it('shows a version that was already waiting, and switches to it when asked', async () => {
    const worker = new FakeWorker();
    registration.waiting = worker;
    await open();
    expect(screen.getByRole('status')).toHaveTextContent(TEXT);
    expect(worker.postMessage).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Update' }));

    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    expect(reload).not.toHaveBeenCalled();

    navigator.serviceWorker.dispatchEvent(new Event('controllerchange'));

    expect(reload).toHaveBeenCalledOnce();
  });

  it('never loads the page again when nobody asked for it', async () => {
    registration.waiting = new FakeWorker();
    await open();

    navigator.serviceWorker.dispatchEvent(new Event('controllerchange'));

    expect(reload).not.toHaveBeenCalled();
  });

  it('says it again after a refresh, when Later was pressed', async () => {
    registration.waiting = new FakeWorker();
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Later' }));
    cleanup();

    await open();

    expect(screen.getByText(TEXT)).toBeVisible();
  });

  it('can be pressed again when an even newer version takes over', async () => {
    registration.waiting = new FakeWorker();
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Update' }));
    const newer = new FakeWorker();
    arrive(newer);

    await userEvent.click(screen.getByRole('button', { name: 'Update' }));

    expect(newer.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
  });

  it('shows a version that arrives while the app is open, and can wait', async () => {
    await open();
    const worker = new FakeWorker();
    arrive(worker);
    expect(screen.getByText(TEXT)).toBeVisible();

    await userEvent.click(screen.getByRole('button', { name: 'Later' }));

    expect(screen.queryByText(TEXT)).not.toBeInTheDocument();
    expect(worker.postMessage).not.toHaveBeenCalled();
  });

  it('looks for a new version when someone comes back to the tab', async () => {
    await open();

    document.dispatchEvent(new Event('visibilitychange'));

    expect(registration.update).toHaveBeenCalledOnce();
  });
});
