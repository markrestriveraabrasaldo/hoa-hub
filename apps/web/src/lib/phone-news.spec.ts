import { describe, expect, it, vi } from 'vitest';
import { followTaps } from './follow-taps.ts';
import { openNews, pathInApp, showNews } from './phone-news.ts';

const APP = 'https://app.example';
const NEWS = {
  title: 'Greenfield Village',
  body: 'Your visitor checked in at North Gate.',
  path: '/passes/12',
  tag: 'pass-12',
};

function fakeWindows(open: readonly { focus: () => Promise<unknown> }[] = []) {
  const told = vi.fn<(message: object) => void>();
  return {
    told,
    matchAll: vi
      .fn<() => Promise<{ focus: () => Promise<unknown>; postMessage: typeof told }[]>>()
      .mockResolvedValue(open.map(({ focus }) => ({ focus, postMessage: told }))),
    openWindow: vi.fn<(path: string) => Promise<unknown>>().mockResolvedValue(null),
  };
}

/** Shows a message, and gives back what the phone was asked to show. */
const show = async (text: string | undefined) => {
  const showNotification = vi
    .fn<(title: string, options?: NotificationOptions) => Promise<void>>()
    .mockResolvedValue();
  await showNews({ showNotification }, text);
  expect(showNotification).toHaveBeenCalledOnce();
  return showNotification.mock.calls[0];
};

/** Task 2.1 of add-phone-notifications. */
describe('a message that reaches the phone', () => {
  it('is shown with the name of the HOA and its sentence, in the place of an older one', async () => {
    expect(await show(JSON.stringify(NEWS))).toEqual([
      'Greenfield Village',
      expect.objectContaining({
        body: 'Your visitor checked in at North Gate.',
        tag: 'pass-12',
        data: { path: '/passes/12' },
      }),
    ]);
  });

  it.each([undefined, '', 'not json', 'null', '[]', '{"title":1,"body":"x"}'])(
    'always shows something, also for what it cannot read: %s',
    async (text) => {
      expect(await show(text)).toEqual([
        'HOA Hub',
        expect.objectContaining({ body: 'There is something new in the app.' }),
      ]);
    },
  );
});

describe('a tap on a notification', () => {
  it('Tap on a visitor notification: opens the app at the pass', async () => {
    const windows = fakeWindows();
    await openNews(windows, { path: '/passes/12' }, APP);
    expect(windows.openWindow).toHaveBeenCalledWith('/passes/12#from-notification');
  });

  it('goes to it in the window of the app that is open', async () => {
    const focus = vi.fn<() => Promise<void>>().mockResolvedValue();
    const windows = fakeWindows([{ focus }]);
    await openNews(windows, { path: '/passes/12' }, APP);
    expect(focus).toHaveBeenCalledOnce();
    expect(windows.told).toHaveBeenCalledWith({ type: 'OPEN_PAGE', path: '/passes/12' });
    expect(windows.openWindow).not.toHaveBeenCalled();
  });

  it('opens a new window when the open one cannot come forward', async () => {
    const windows = fakeWindows([{ focus: () => Promise.reject(new Error('Not allowed')) }]);
    await openNews(windows, { path: '/bills' }, APP);
    expect(windows.openWindow).toHaveBeenCalledWith('/bills#from-notification');
  });

  it.each([
    'https://example.com/passes/12',
    '//example.com/passes/12',
    '/\\example.com',
    'javascript:alert(1)',
    'passes/12',
    '/api/auth/me',
    '/\\',
    42,
    null,
    undefined,
  ])('Address outside the app: %s opens the first page instead', async (path) => {
    const windows = fakeWindows();
    await openNews(windows, { path }, APP);
    expect(windows.openWindow).toHaveBeenCalledWith('/#from-notification');
  });

  it('keeps nothing of an address but its path', () => {
    expect(pathInApp('/announcements/5', APP)).toBe('/announcements/5');
    expect(pathInApp('/reset-password?a=b#token=x', APP)).toBe('/reset-password');
  });

  it('Notification of the other HOA: keeps which HOA it is, and nothing else of the address', () => {
    expect(pathInApp('/bills?hoa=2&a=b#token=x', APP)).toBe('/bills?hoa=2');
    expect(pathInApp('/bills?hoa=2%26a', APP)).toBe('/bills');
    expect(pathInApp('https://other.example/bills?hoa=2', APP)).toBe('/');
  });

  it('takes the open window to the page, and listens to nothing else', () => {
    const serviceWorker = Object.assign(new EventTarget(), { startMessages: () => undefined });
    vi.stubGlobal(
      'navigator',
      Object.create(navigator, { serviceWorker: { value: serviceWorker } }),
    );
    const goTo = vi.fn<(address: string) => void>();
    followTaps(goTo);
    for (const data of [
      { type: 'OTHER', path: '/bills' },
      null,
      { type: 'OPEN_PAGE', path: '/bills' },
    ]) {
      serviceWorker.dispatchEvent(new MessageEvent('message', { data }));
    }
    expect(goTo.mock.calls).toEqual([['/bills#from-notification']]);
  });
});
