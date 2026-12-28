import { dictionary } from '@zxcvbn-ts/language-common';

/** The shortest password accepted (sign-in spec, "Password rules"). */
export const MIN_PASSWORD_LENGTH = 10;
/** Long enough for any passphrase, short enough that hashing one cannot be used to slow the server. */
export const MAX_PASSWORD_LENGTH = 128;

export type PasswordProblem = 'too_short' | 'too_long' | 'too_common';

/** What the person is told. Each says how to fix it. */
export const PASSWORD_PROBLEM_MESSAGES: Readonly<Record<PasswordProblem, string>> = {
  too_short: `Use at least ${MIN_PASSWORD_LENGTH} characters.`,
  too_long: `Use at most ${MAX_PASSWORD_LENGTH} characters.`,
  too_common: 'That password is too common. Choose one that is harder to guess.',
};

/**
 * The bundled list of common passwords (design Decision 4): about 49,000,
 * ranked from a public release of ten million leaked passwords. It ships
 * with the app, so checking a password never sends it anywhere.
 */
const COMMON_PASSWORDS: ReadonlySet<string> = new Set(dictionary['passwords-common']);

/**
 * Says what is wrong with a new password, or nothing if it is acceptable.
 *
 * A password is too common when it is on the list, in any mix of capitals,
 * or when it is a listed password with digits added to the end. The second
 * rule is what makes "password123456" too common, as the spec requires: the
 * list holds "password" and "password123", but not every count of digits.
 */
export function passwordProblem(password: string): PasswordProblem | undefined {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return 'too_short';
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return 'too_long';
  }
  const lowered = password.toLowerCase();
  const withoutEndDigits = lowered.replace(/\d+$/, '');
  if (COMMON_PASSWORDS.has(lowered) || COMMON_PASSWORDS.has(withoutEndDigits)) {
    return 'too_common';
  }
  return undefined;
}
