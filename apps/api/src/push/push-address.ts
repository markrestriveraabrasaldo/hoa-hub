/**
 * The one exception to SEC-11 (add-phone-notifications, Decision 8): the
 * server calls an address that a person's browser gave, because that is where
 * the notifications of their device go. So it only ever calls the carrying
 * services below, and everything that decides uses the parsed address, never
 * the text that was sent.
 */

/** Hosts that are a carrying service by themselves. */
const EXACT_HOSTS: ReadonlySet<string> = new Set([
  // Chrome, Edge on Android, and most other browsers on Android.
  'fcm.googleapis.com',
  // Firefox.
  'updates.push.services.mozilla.com',
]);
/** Carrying services that use many hosts under one name. Each starts with a dot, so only whole labels match. */
const HOST_ENDINGS: readonly string[] = [
  // Safari on iPhone, iPad and Mac.
  '.push.apple.com',
  // Edge on Windows.
  '.notify.windows.com',
];

/** Longer than any carrying service gives out, and short enough to save. */
export const ADDRESS_MAX_LENGTH = 2000;

/**
 * The address as the server will call it, or nothing when it is not a secure
 * address of a known carrying service.
 */
export function carrierAddress(given: string): URL | undefined {
  if (given.length > ADDRESS_MAX_LENGTH || !URL.canParse(given)) {
    return undefined;
  }
  const address = new URL(given);
  // The parser writes the host in small letters, and leaves out the usual port.
  const isPlain = address.username === '' && address.password === '' && address.port === '';
  if (address.protocol !== 'https:' || !isPlain) {
    return undefined;
  }
  const { hostname } = address;
  const isKnown =
    EXACT_HOSTS.has(hostname) || HOST_ENDINGS.some((ending) => hostname.endsWith(ending));
  return isKnown ? address : undefined;
}
