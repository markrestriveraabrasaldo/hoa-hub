import { AppError } from '../errors/app-errors.js';

/**
 * The one answer to a failed sign-in, whether the password was wrong or the
 * email has no account, so the answer never shows who has an account (SEC-8).
 */
export class WrongEmailOrPasswordError extends AppError {
  override readonly name = 'WrongEmailOrPasswordError';
  readonly status = 401;
  readonly code = 'wrong_email_or_password';

  constructor() {
    super('Wrong email or password');
  }
}

/** The password was right, but the email has not been verified yet. */
export class EmailNotVerifiedError extends AppError {
  override readonly name = 'EmailNotVerifiedError';
  readonly status = 403;
  readonly code = 'email_not_verified';

  constructor() {
    super('Verify your email before you sign in. You can ask for the verification email again.');
  }
}

/** The password was right, but the HOA has removed this person. */
export class AccessEndedError extends AppError {
  override readonly name = 'AccessEndedError';
  readonly status = 403;
  readonly code = 'access_ended';

  constructor() {
    super('Your access has ended. Contact your HOA if you think this is a mistake.');
  }
}

/** An emailed link that is unknown, changed, already used or expired. One answer for all four. */
export class LinkNotValidError extends AppError {
  override readonly name = 'LinkNotValidError';
  readonly status = 400;
  readonly code = 'link_not_valid';

  constructor() {
    super('This link has expired or was already used. Ask for a new one.');
  }
}

/** The same kind of email went to this account less than a minute ago (design Decision 8). */
export class EmailSentRecentlyError extends AppError {
  override readonly name = 'EmailSentRecentlyError';
  readonly status = 429;
  readonly code = 'email_sent_recently';

  constructor(readonly secondsToWait: number) {
    super(
      `We sent you an email less than a minute ago. You can ask again in ${String(secondsToWait)} ${secondsToWait === 1 ? 'second' : 'seconds'}.`,
    );
  }
}

/** The email service did not take the email. The step it belongs to is not done. */
export class EmailCouldNotBeSentError extends AppError {
  override readonly name = 'EmailCouldNotBeSentError';
  readonly status = 503;
  readonly code = 'email_not_sent';

  constructor() {
    super('The email could not be sent. Try again in a few minutes.');
  }
}

/** Changing a password needs the current one, and this was not it. */
export class WrongCurrentPasswordError extends AppError {
  override readonly name = 'WrongCurrentPasswordError';
  readonly status = 400;
  readonly code = 'wrong_current_password';

  constructor() {
    super('That is not your current password.');
  }
}

/** Google sign-in is not set up here, or could not be started. */
export class GoogleUnavailableError extends AppError {
  override readonly name = 'GoogleUnavailableError';
  readonly status = 503;
  readonly code = 'google_unavailable';

  constructor() {
    super('Google sign-in is unavailable right now. Sign in with your email and password.');
  }
}
