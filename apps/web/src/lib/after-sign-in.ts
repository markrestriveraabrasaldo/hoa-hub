/** Where this tab goes after signing in, such as the page of a tapped notification. It has to outlast Google's page. */
const KEPT_AS = 'hoa-hub.after-sign-in';

/** The link of an invite holds a secret, so it is never written down. Google's page loses it. */
let secretPage: string | null = null;

export function keepForAfterSignIn(path: string): void {
  secretPage = null;
  sessionStorage.setItem(KEPT_AS, path);
}

export function keepSecretForAfterSignIn(path: string): void {
  forgetPageAfterSignIn();
  secretPage = path;
}

export function pageAfterSignIn(): string | null {
  return secretPage ?? sessionStorage.getItem(KEPT_AS);
}

export function forgetPageAfterSignIn(): void {
  secretPage = null;
  sessionStorage.removeItem(KEPT_AS);
}
