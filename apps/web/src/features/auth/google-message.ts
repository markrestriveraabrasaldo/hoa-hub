/** Why a Google sign-in did not go through. The backend sends the word in `/sign-in?google=`. */
const MESSAGES: ReadonlyMap<string, string> = new Map([
  ['no_account', 'There is no HOA Hub account with that email. Ask your HOA for its join link.'],
  [
    'google_email_not_verified',
    'Google has not verified that email address. Sign in with your email and password.',
  ],
  [
    'email_not_verified',
    'Verify your email before you sign in with Google. Sign in with your password to get the link again.',
  ],
  [
    'access_ended',
    'Your access has ended. Contact your HOA or estate if you think this is a mistake.',
  ],
  ['unavailable', 'Google sign-in is unavailable right now. Sign in with your email and password.'],
]);

/** Nothing for a word it does not know, and for a person who changed their mind on Google's page. */
export function googleMessage(outcome: string | null): string | null {
  return outcome === null ? null : (MESSAGES.get(outcome) ?? null);
}

/** The same for someone signing up, whom the backend sends back to `/join/<code>?google=`. */
const SIGN_UP_MESSAGES: ReadonlyMap<string, string> = new Map([
  [
    'has_account',
    'This email already has an account. Sign in first, then open this join link again.',
  ],
  [
    'google_email_not_verified',
    'Google has not verified that email address. Fill in the form instead.',
  ],
  ['too_many_sign_ups', 'Too many people signed up from your network. Try again in an hour.'],
  ['unavailable', 'Google is unavailable right now. Fill in the form instead.'],
]);

export function googleSignUpMessage(outcome: string | null): string | null {
  return outcome === null ? null : (SIGN_UP_MESSAGES.get(outcome) ?? null);
}
