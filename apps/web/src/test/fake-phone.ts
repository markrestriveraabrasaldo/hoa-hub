import { vi } from 'vitest';

export const SERVER_KEY = 'BServerKey-_1234';
const ANDROID =
  'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
/** Safari on an iPhone, which has no notifications until the app is on the Home Screen. */
export const iPhoneSafari = (version: string) =>
  `Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${version} Mobile/15E148 Safari/604.1`;

function keyBytes(key: string): ArrayBuffer {
  const text = atob(key.replaceAll('-', '+').replaceAll('_', '/'));
  return Uint8Array.from(text, (letter) => letter.codePointAt(0) ?? 0).buffer;
}

/**
 * Puts a phone that can show notifications in the place of the test browser.
 * Change `answer` for what the person says to its question, and `worksOnline`
 * for a carrying service that cannot be reached.
 */
export function fakePhone({
  permission = 'default',
  onWithKey,
  userAgent = ANDROID,
}: {
  readonly permission?: NotificationPermission;
  /** It has an address already, for this key of the server. */
  readonly onWithKey?: string;
  readonly userAgent?: string;
} = {}) {
  const phone = {
    permission,
    answer: 'granted' as NotificationPermission,
    worksOnline: true,
    asked: 0,
    /** The address it has now. */
    address: null as string | null,
    subscribedWith: [] as string[],
    /** What happened, in order, for tests that also put the server's part in it. */
    events: [] as string[],
  };
  let made = 0;
  let current: object | null = null;
  const subscribe = (key: string): object => {
    made += 1;
    const endpoint = `https://fcm.googleapis.com/fcm/send/device-${String(made)}`;
    phone.address = endpoint;
    current = {
      endpoint,
      options: { applicationServerKey: keyBytes(key) },
      toJSON: () => ({ endpoint, keys: { p256dh: 'the-public-key', auth: 'the-auth' } }),
      unsubscribe: () => {
        phone.events.push('address ended');
        phone.address = null;
        current = null;
        return Promise.resolve(true);
      },
    };
    return current;
  };
  if (onWithKey !== undefined) {
    subscribe(onWithKey);
  }
  const registration = {
    pushManager: {
      getSubscription: () => Promise.resolve(current),
      subscribe: ({ applicationServerKey: key }: { applicationServerKey: string }) => {
        if (!phone.worksOnline) {
          return Promise.reject(new DOMException('Registration failed', 'AbortError'));
        }
        phone.subscribedWith.push(key);
        return Promise.resolve(subscribe(key));
      },
    },
  };
  const serviceWorker = Object.assign(new EventTarget(), {
    ready: Promise.resolve(registration),
    getRegistration: () => Promise.resolve(registration),
    startMessages: vi.fn<() => void>(),
  });
  vi.stubGlobal(
    'navigator',
    Object.create(navigator, {
      serviceWorker: { value: serviceWorker },
      userAgent: { value: userAgent },
    }),
  );
  vi.stubGlobal('PushManager', {});
  vi.stubGlobal('Notification', {
    get permission() {
      return phone.permission;
    },
    requestPermission: () => {
      phone.asked += 1;
      phone.permission = phone.answer;
      return Promise.resolve(phone.answer);
    },
  });
  return phone;
}

/** A browser that cannot show notifications at all, as the test browser is. */
export function otherBrowser(userAgent: string): void {
  vi.stubGlobal('navigator', Object.create(navigator, { userAgent: { value: userAgent } }));
}
