/**
 * Putting the app on the Home Screen (add-home-screen-guide). An iPhone or an
 * iPad has no way for a website to do it, so the person is told where to
 * press. Android has a question of its own, which the app can bring up.
 */

/**
 * Where the browser of an iPhone or an iPad has its Share button: behind the
 * three dots at the bottom (Safari since iOS 26), at the bottom itself (Safari
 * before that), or at the top beside the address.
 */
export type ShareButton = 'behind_dots' | 'bottom' | 'top';

/** The first version that shows notifications, for an app on the Home Screen only. */
const FIRST_IOS = 16.4;
/** The first Safari with the three dots. */
const FIRST_WITH_DOTS = 26;
/** How long "Not now" counts. */
const QUIET_MS = 7 * 24 * 60 * 60 * 1000;
/** When someone pressed "Not now" on this device, with nothing about the person in it. */
const NOT_NOW = 'hoa-hub.home-screen-not-now';

/** An app that was installed opens in a window of its own. iPhones say so in their own way. */
export function isInstalledApp(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    ('standalone' in navigator && navigator.standalone === true)
  );
}

/**
 * For a browser on an iPhone or iPad that can add the app to the Home Screen,
 * and then show notifications. Nothing for any other device, for the app on
 * the Home Screen itself, and for a browser whose buttons we do not know.
 */
export function findShareButton(): ShareButton | null {
  const { userAgent, maxTouchPoints } = navigator;
  const isPhone = /iPhone/.test(userAgent);
  // An iPad says it is a Mac. No Mac has a screen to touch.
  const isTablet = /iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  if (!(isPhone || isTablet) || isInstalledApp()) {
    return null;
  }
  if (/CriOS/.test(userAgent)) {
    const [, major = '0', minor = '0'] = /OS (\d+)_(\d+)/.exec(userAgent) ?? [];
    return Number(`${major}.${minor}`) >= FIRST_IOS ? 'top' : null;
  }
  // Only Safari itself has a version after its own name. Other browsers there have a name of their own too.
  const version = Number(/Version\/(\d+\.\d+)/.exec(userAgent)?.[1] ?? 0);
  if (version < FIRST_IOS || /FxiOS|EdgiOS|OPT\/|OPiOS/.test(userAgent)) {
    return null;
  }
  if (isTablet) {
    return 'top';
  }
  return version >= FIRST_WITH_DOTS ? 'behind_dots' : 'bottom';
}

/** What to call it in a sentence. */
export function appleName(): 'iPhone' | 'iPad' {
  return /iPhone/.test(navigator.userAgent) ? 'iPhone' : 'iPad';
}

export function saidNotNow(): boolean {
  const saidAt = Number(localStorage.getItem(NOT_NOW) ?? 0);
  return Date.now() - saidAt < QUIET_MS;
}

export function sayNotNow(): void {
  localStorage.setItem(NOT_NOW, String(Date.now()));
}

/** What Chrome on Android gives a website that can be added. The types of the browser do not have it. */
interface Offer extends Event {
  /** Brings up the question of the phone. Works once. */
  readonly prompt: () => Promise<unknown>;
  readonly userChoice: Promise<{ readonly outcome: 'accepted' | 'dismissed' }>;
}

let offer: Offer | null = null;

/** Keeps the offer of the phone for our own button. It comes on its own, early, so this starts with the app. */
export function watchForOffer(): void {
  window.addEventListener('beforeinstallprompt', (event) => {
    if (/Android/.test(navigator.userAgent) && isOffer(event)) {
      // Our page says what it is about first.
      event.preventDefault();
      offer = event;
    }
  });
  window.addEventListener('appinstalled', () => {
    offer = null;
  });
}

function isOffer(event: Event): event is Offer {
  return 'prompt' in event && 'userChoice' in event;
}

export function canAddByButton(): boolean {
  return offer !== null && !isInstalledApp();
}

/** Brings up the question of the phone, and says whether the person agreed. Call it from a press. */
export async function addByButton(): Promise<boolean> {
  const now = offer;
  offer = null;
  if (now === null) {
    return false;
  }
  try {
    await now.prompt();
    return (await now.userChoice).outcome === 'accepted';
  } catch {
    // The phone took its offer back.
    return false;
  }
}
