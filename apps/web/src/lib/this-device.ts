import { ApiError } from './api-client.ts';

/**
 * What the browser of this device knows about notifications (Web Push). The
 * only place that talks to it. What the server knows is in
 * `features/auth/push-api.ts`.
 */

/** Where the carrying service reaches this device, and the keys to write to it with. */
export interface DeviceAddress {
  readonly address: string;
  readonly p256dh: string;
  readonly auth: string;
}

export interface ThisDevice {
  /**
   * `no` for a browser that cannot do it. `on_home_screen` for an iPhone in
   * Safari, which can once the app is on the Home Screen.
   */
  readonly canShow: 'yes' | 'on_home_screen' | 'no';
  /** What the person answered to the question of the phone. `default` is no answer yet. */
  readonly permission: NotificationPermission;
  readonly address: string | null;
  /** The key of the server that the address was made for, where the browser says it. */
  readonly key: string | null;
}

/** The app's own service worker is there within a moment of the first visit. */
const WORKER_MS = 10_000;
/** Signing out does not wait longer than this for the browser. */
const ENDING_MS = 3000;
/** The first iPhones that can do it. */
const FIRST_IOS = 16.4;

/** An app that was installed opens in a window of its own. iPhones say so in their own way. */
export function isInstalledApp(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    ('standalone' in navigator && navigator.standalone === true)
  );
}

/** The word for it in a sentence: `this phone`, or `this device` for anything else. */
export function deviceWord(): 'phone' | 'device' {
  return /iPhone|Android.*Mobile/.test(navigator.userAgent) ? 'phone' : 'device';
}

/** Safari on an iPhone or iPad that is new enough, and not the app on its Home Screen. */
function needsHomeScreen(): boolean {
  const { userAgent, maxTouchPoints } = navigator;
  // An iPad says it is a Mac. No Mac has a screen to touch.
  const isApple =
    /iPhone|iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  // Only Safari itself has a version after its own name. Other browsers there have a name of their own too.
  const version = /Version\/(\d+\.\d+)/.exec(userAgent)?.[1];
  const isSafari = version !== undefined && !/CriOS|FxiOS|EdgiOS|OPT\/|OPiOS/.test(userAgent);
  return isApple && isSafari && Number(version) >= FIRST_IOS && !isInstalledApp();
}

/** What this device can do now, and whether it has an address. Asks the person nothing. */
export async function readDevice(): Promise<ThisDevice> {
  const nothing = { permission: 'default', address: null, key: null } as const;
  if (!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)) {
    return { canShow: needsHomeScreen() ? 'on_home_screen' : 'no', ...nothing };
  }
  const { permission } = Notification;
  const subscription = await currentSubscription();
  return subscription === null
    ? { ...nothing, canShow: 'yes', permission }
    : { canShow: 'yes', permission, address: subscription.endpoint, key: keyOf(subscription) };
}

async function currentSubscription(): Promise<PushSubscription | null> {
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    return (await registration?.pushManager.getSubscription()) ?? null;
  } catch {
    // Some browsers refuse in a private window.
    return null;
  }
}

/**
 * Asks the question of the phone and gets an address. Nothing when the person
 * did not allow it. Call it from a press, before anything that waits: phones
 * do not ask otherwise.
 */
export async function askAndGetAddress(key: string): Promise<DeviceAddress | null> {
  const answer = await Notification.requestPermission();
  return answer === 'granted' ? getAddress(key) : null;
}

/** An address for this key of the server. One for another key is ended first, because nothing could be sent to it. */
export async function getAddress(key: string): Promise<DeviceAddress> {
  try {
    const { pushManager } = await within(WORKER_MS, navigator.serviceWorker.ready);
    let subscription = await pushManager.getSubscription();
    if (subscription !== null && (keyOf(subscription) ?? key) !== key) {
      await subscription.unsubscribe();
      subscription = null;
    }
    subscription ??= await pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: key,
    });
    const { keys } = subscription.toJSON();
    return {
      address: subscription.endpoint,
      p256dh: keys?.['p256dh'] ?? '',
      auth: keys?.['auth'] ?? '',
    };
  } catch (error) {
    // A private window, a browser that turned it off, or no connection to the carrying service.
    throw Object.assign(
      new ApiError(
        'device_failed',
        `This ${deviceWord()} could not turn notifications on. Check your internet and try again.`,
      ),
      { cause: error },
    );
  }
}

/** Where notifications for this device go, if anywhere. */
export async function addressOfDevice(): Promise<string | null> {
  return 'serviceWorker' in navigator ? ((await currentSubscription())?.endpoint ?? null) : null;
}

/**
 * Ends the address in the browser itself, which needs no server of ours: from
 * then on nothing can show here. Gives back the address, to take off the list
 * of the server. Never fails, because signing out goes on whatever happens.
 */
export async function endAddress(): Promise<string | null> {
  if (!('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const subscription = await within(ENDING_MS, currentSubscription());
    if (subscription === null) {
      return null;
    }
    await within(ENDING_MS, subscription.unsubscribe()).catch(() => undefined);
    return subscription.endpoint;
  } catch {
    return null;
  }
}

function keyOf({ options }: PushSubscription): string | null {
  const key = options.applicationServerKey;
  if (key === null) {
    return null;
  }
  // As the server writes it: base64 for addresses, without the filling at the end.
  return btoa(String.fromCharCode(...new Uint8Array(key)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}

/** Fails when it takes too long. */
async function within<T>(milliseconds: number, promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooLong = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error('The browser did not answer.'));
    }, milliseconds);
  });
  try {
    return await Promise.race([promise, tooLong]);
  } finally {
    clearTimeout(timer);
  }
}
