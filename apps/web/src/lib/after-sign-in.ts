/** Where this tab goes after signing in, when a notification was tapped. It has to outlast Google's page. */
const KEPT_AS = 'hoa-hub.after-sign-in';

export function keepForAfterSignIn(path: string): void {
  sessionStorage.setItem(KEPT_AS, path);
}

export function pageAfterSignIn(): string | null {
  return sessionStorage.getItem(KEPT_AS);
}

export function forgetPageAfterSignIn(): void {
  sessionStorage.removeItem(KEPT_AS);
}
