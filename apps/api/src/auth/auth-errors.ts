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

/** A Product Owner turned the feature off for this HOA. It says no more: nobody there is told about it. */
export class FeatureOffError extends AppError {
  override readonly name = 'FeatureOffError';
  readonly status = 404;
  readonly code = 'feature_off';

  constructor() {
    super('Not found.');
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

/** The password was right, but the HOA or estate has removed this person. */
export class AccessEndedError extends AppError {
  override readonly name = 'AccessEndedError';
  readonly status = 403;
  readonly code = 'access_ended';

  constructor() {
    super('Your access has ended. Contact your HOA or estate if you think this is a mistake.');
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

/** The same kind of email went to this address less than a minute ago (design Decision 8). */
export class EmailSentRecentlyError extends AppError {
  override readonly name = 'EmailSentRecentlyError';
  readonly status = 429;
  readonly code = 'email_sent_recently';

  constructor(readonly secondsToWait: number) {
    super(
      `That email was sent less than a minute ago. You can send it again in ${String(secondsToWait)} ${secondsToWait === 1 ? 'second' : 'seconds'}.`,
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

/** An admin has not typed their sign-in code yet, so nothing opens. */
export class SignInCodeNeededError extends AppError {
  override readonly name = 'SignInCodeNeededError';
  readonly status = 403;
  readonly code = 'sign_in_code_needed';

  constructor() {
    super('Type your sign-in code to continue.');
  }
}

/** Too many wrong sign-in codes in a row. Not even a right one works for a while. */
export class SignInCodeLockedError extends AppError {
  override readonly name = 'SignInCodeLockedError';
  readonly status = 429;
  readonly code = 'sign_in_code_locked';

  constructor() {
    super('Too many wrong codes. Wait 15 minutes, then try again.');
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

/** An invite link that is unknown, changed, already used or expired. One answer for all four. */
export class InviteNotValidError extends AppError {
  override readonly name = 'InviteNotValidError';
  readonly status = 400;
  readonly code = 'invite_not_valid';

  constructor() {
    super('This invite has expired or was already used. Ask whoever invited you for a new one.');
  }
}

/** The invited email already has an account, and an email can only have one. Never says where. */
export class EmailHasAccountError extends AppError {
  override readonly name = 'EmailHasAccountError';
  readonly status = 409;
  readonly code = 'email_has_account';

  constructor() {
    super('This email already has an account, so it cannot accept an invite.');
  }
}

/** The person an admin invites is already in that same HOA or estate. */
export class AlreadyInHoaError extends AppError {
  override readonly name = 'AlreadyInHoaError';
  readonly status = 409;
  readonly code = 'already_in_hoa';

  constructor() {
    super('This person already has an account here.');
  }
}

/** A join link that never existed or has been replaced. */
export class JoinLinkNotValidError extends AppError {
  override readonly name = 'JoinLinkNotValidError';
  readonly status = 404;
  readonly code = 'join_link_not_valid';

  constructor() {
    super('This join link is not valid. Ask your HOA for the current one.');
  }
}

/** Nobody can sign up to an HOA that has no lots to choose from. */
export class HoaHasNoLotsError extends AppError {
  override readonly name = 'HoaHasNoLotsError';
  readonly status = 409;
  readonly code = 'hoa_has_no_lots';

  constructor() {
    super("Your HOA hasn't set up lots yet. Ask your HOA Admin, then try again.");
  }
}

/** A lot someone belongs to, now or in the past, stays so the history stays right. */
export class LotInUseError extends AppError {
  override readonly name = 'LotInUseError';
  readonly status = 409;
  readonly code = 'lot_in_use';

  constructor() {
    super('People or bills belong to this lot, so it cannot be removed.');
  }
}

/** Each village or phase belongs to at most one HOA (estates spec, "Area already owned"). */
export class AreaOwnedError extends AppError {
  override readonly name = 'AreaOwnedError';
  readonly status = 409;
  readonly code = 'area_owned';

  constructor() {
    super('This area already belongs to an HOA. Unlink it there first.');
  }
}

const IN_USE = {
  estate: 'This estate has villages, gates or people, so it cannot be deleted.',
  village: 'This village has phases, an HOA or lots, so it cannot be deleted.',
  phase: 'This phase has an HOA or lots, so it cannot be deleted.',
  hoa: 'Someone has joined this HOA, or it has lots or a map, so it cannot be deleted.',
} as const;

/** Only what nobody uses yet can be deleted (estates spec, "Deleting what is not used"). */
export class InUseError extends AppError {
  override readonly name = 'InUseError';
  readonly status = 409;
  readonly code = 'in_use';

  constructor(what: keyof typeof IN_USE) {
    super(IN_USE[what]);
  }
}

/** More than 10 sign-ups an hour from one network address. */
export class TooManySignUpsError extends AppError {
  override readonly name = 'TooManySignUpsError';
  readonly status = 429;
  readonly code = 'too_many_sign_ups';

  constructor() {
    super('Too many people signed up from your network. Try again in an hour.');
  }
}

/** Another HOA Admin decided first, or the request expired. */
export class RequestAlreadyHandledError extends AppError {
  override readonly name = 'RequestAlreadyHandledError';
  readonly status = 409;
  readonly code = 'request_already_handled';

  constructor() {
    super('This request was already handled.');
  }
}

/** An HOA always keeps at least one HOA Admin, and an estate one Estate Admin (membership spec, "Removing the last admin"). */
export class LastAdminError extends AppError {
  override readonly name = 'LastAdminError';
  readonly status = 409;
  readonly code = 'last_admin';

  constructor() {
    super('This is the only admin. A Product Owner must appoint another admin first.');
  }
}

/** Nobody removes themselves, so there is always a Product Owner (product-owners spec). */
export class OwnProductOwnerError extends AppError {
  override readonly name = 'OwnProductOwnerError';
  readonly status = 409;
  readonly code = 'own_product_owner';

  constructor() {
    super('You can’t remove yourself. Another product owner can.');
  }
}

/** Details can only be erased while the person is out of the HOA and not asking to come back. */
export class NotRemovedError extends AppError {
  override readonly name = 'NotRemovedError';
  readonly status = 409;
  readonly code = 'not_removed';

  constructor() {
    super(
      'This person still belongs here or is asking to join. Their details can be erased once they are removed, and any new request is rejected.',
    );
  }
}

/** An account can be in 5 HOAs, counting requests that wait (second-hoa spec, "Sixth HOA"). */
export class TooManyHoasError extends AppError {
  override readonly name = 'TooManyHoasError';
  readonly status = 409;
  readonly code = 'too_many_hoas';

  constructor() {
    super(
      'You are in 5 HOAs already, counting requests that wait. That is the most for one account.',
    );
  }
}

/** A guard, an Estate Admin and a Product Owner never have a second place. */
export class OnePlaceOnlyError extends AppError {
  override readonly name = 'OnePlaceOnlyError';
  readonly status = 409;
  readonly code = 'one_place_only';

  constructor() {
    super(
      'An account of a guard, an Estate Admin or a Product Owner can’t be in another HOA. Use another email for this one.',
    );
  }
}

/** The invite is for a guard, and the invited email is used in another HOA. Only its owner is told. */
export class NeedsOwnEmailError extends AppError {
  override readonly name = 'NeedsOwnEmailError';
  readonly status = 409;
  readonly code = 'needs_own_email';

  constructor() {
    super(
      'This work needs an email of its own, and you use this one somewhere else. Ask for an invite to another email.',
    );
  }
}

/** Someone asks to join a second HOA before the first one let them in. */
export class NoActivePlaceError extends AppError {
  override readonly name = 'NoActivePlaceError';
  readonly status = 409;
  readonly code = 'no_active_place';

  constructor() {
    super('You can ask to join another HOA once your first one has approved you.');
  }
}

/** The invite was sent to another email than the one that is signed in. */
export class InviteForSomeoneElseError extends AppError {
  override readonly name = 'InviteForSomeoneElseError';
  readonly status = 403;
  readonly code = 'invite_for_someone_else';

  constructor() {
    super('This invite is for another email. Sign in with the email that it was sent to.');
  }
}

/** The invited email has an account, so whoever signs in to it accepts, and nobody gets to set a new password. */
export class SignInToAcceptError extends AppError {
  override readonly name = 'SignInToAcceptError';
  readonly status = 409;
  readonly code = 'sign_in_to_accept';

  constructor() {
    super('This email already has an account. Sign in, then accept the invite.');
  }
}

/** The page shows another HOA than the one that is open, such as in an old tab (add-second-hoa, Decision 3). */
export class OtherHoaOpenError extends AppError {
  override readonly name = 'OtherHoaOpenError';
  readonly status = 409;
  readonly code = 'other_hoa_open';

  constructor() {
    super('Another HOA is open now, so nothing was changed.');
  }
}
