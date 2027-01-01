/**
 * The part of phone notifications that runs in the service worker
 * (add-phone-notifications, Decision 11). It is apart
 * from `sw.ts` so that it can be tested, and it imports nothing,
 * so that the service worker stays small.
 */

/** Says that the page was opened by a tap, so that a person who has to sign in first gets there after it. */
export const FROM_NOTIFICATION = '#from-notification';

/** What the server puts in a message. */
interface News {
  readonly title: string;
  readonly body: string;
  readonly path: string;
  readonly tag: string;
}

/** Shown when a message cannot be read: a phone stops an app that gets one and shows nothing. */
const SOMETHING_NEW: News = {
  title: 'HOA Hub',
  body: 'There is something new in the app.',
  path: '/',
  tag: 'news',
};

/** A path of the app, or its first page for anything else. */
export function pathInApp(given: unknown, origin: string): string {
  if (typeof given !== 'string' || !given.startsWith('/')) {
    return '/';
  }
  // `//example.com` and `/\example.com` begin with a slash and are other sites.
  if (!URL.canParse(given, origin)) {
    return '/';
  }
  const address = new URL(given, origin);
  const isInApp = address.origin === origin && !address.pathname.startsWith('/api/');
  return isInApp ? `${address.pathname}${hoaOf(address)}` : '/';
}

/** Which HOA the news is from, for someone in several. Nothing else of an address is kept. */
function hoaOf({ searchParams }: URL): string {
  const hoaId = searchParams.get('hoa') ?? '';
  return /^\d{1,15}$/.test(hoaId) ? `?hoa=${hoaId}` : '';
}

/** One field of what came in a message or sits in a notification, of which nothing is known yet. */
export function fieldOf(given: unknown, name: string): unknown {
  return typeof given === 'object' && given !== null
    ? (Object.getOwnPropertyDescriptor(given, name)?.value as unknown)
    : undefined;
}

function readNews(text: string | undefined): News {
  let given: unknown;
  try {
    given = JSON.parse(text ?? '');
  } catch {
    return SOMETHING_NEW;
  }
  const [title, body, path, tag] = ['title', 'body', 'path', 'tag'].map((name) =>
    fieldOf(given, name),
  );
  return typeof title === 'string' && typeof body === 'string'
    ? {
        title,
        body,
        path: typeof path === 'string' ? path : '/',
        tag: typeof tag === 'string' ? tag : SOMETHING_NEW.tag,
      }
    : SOMETHING_NEW;
}

/** Shows what came. It always shows something, also while the app is open. */
export function showNews(
  registration: Pick<ServiceWorkerRegistration, 'showNotification'>,
  text: string | undefined,
): Promise<void> {
  const { title, body, path, tag } = readNews(text);
  const options: NotificationOptions & { readonly renotify: boolean } = {
    body,
    tag,
    // One that takes the place of an older one rings too.
    renotify: true,
    icon: '/icons/icon-192.png',
    data: { path },
  };
  return registration.showNotification(title, options);
}

/** A window of the app, as the service worker knows it. */
interface AppWindow {
  readonly focus: () => Promise<unknown>;
  readonly postMessage: (message: object) => void;
}
interface AppWindows {
  readonly matchAll: (options: {
    readonly type: 'window';
    readonly includeUncontrolled: boolean;
  }) => Promise<readonly AppWindow[]>;
  readonly openWindow: (path: string) => Promise<unknown>;
}

/** What a tap tells a window of the app that is already open. */
export const OPEN = 'OPEN_PAGE';

/** Opens the page that a notification is about, in a window of the app that is open if there is one. */
export async function openNews(windows: AppWindows, data: unknown, origin: string): Promise<void> {
  const path = pathInApp(fieldOf(data, 'path'), origin);
  // The one that was used last comes first.
  const [open] = await windows.matchAll({ type: 'window', includeUncontrolled: true });
  if (open !== undefined) {
    try {
      await open.focus();
      // oxlint-disable-next-line unicorn/require-post-message-target-origin -- from a service worker, which only reaches its own site
      open.postMessage({ type: OPEN, path });
      return;
    } catch {
      // It was closed meanwhile, or the phone does not let it come forward.
    }
  }
  await windows.openWindow(path + FROM_NOTIFICATION);
}
