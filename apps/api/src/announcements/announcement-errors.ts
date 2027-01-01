import { AppError } from '../errors/app-errors.js';

/** How many Important posts an HOA may send in a day (proposal, "Misuse and abuse"). */
export const IMPORTANT_POSTS_A_DAY = 3;

/** The HOA has used its Important posts of today. */
export class TooManyImportantError extends AppError {
  override readonly name = 'TooManyImportantError';
  readonly status = 409;
  readonly code = 'too_many_important';

  constructor() {
    super(
      `Your HOA has posted ${String(IMPORTANT_POSTS_A_DAY)} Important announcements today. Post this one without Important, or tomorrow.`,
    );
  }
}

/** The file storage did not take the photo. Nothing was saved. */
export class PhotoNotSavedError extends AppError {
  override readonly name = 'PhotoNotSavedError';
  readonly status = 503;
  readonly code = 'photo_not_saved';

  constructor() {
    super('The photo could not be stored, so nothing was posted. Try again.');
  }
}

/** A link that stops the emails, with a token that is changed or unknown. */
export class LinkNotWorkingError extends AppError {
  override readonly name = 'LinkNotWorkingError';
  readonly status = 404;
  readonly code = 'link_not_working';

  constructor() {
    super('This link does not work. Use the link in your newest email.');
  }
}

/** Too many wrong links came from this network address. */
export class TooManyLinkTriesError extends AppError {
  override readonly name = 'TooManyLinkTriesError';
  readonly status = 429;
  readonly code = 'too_many_link_tries';

  constructor() {
    super('Too many tries. Wait 10 minutes and try again.');
  }
}
