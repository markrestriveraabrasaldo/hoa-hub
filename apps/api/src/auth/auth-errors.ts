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
