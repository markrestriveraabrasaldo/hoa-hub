import { AppError } from '../errors/app-errors.js';

/** The caller does not hold the editing lock, or no longer does (design Decision 10). */
export class NotEditingError extends AppError {
  override readonly name = 'NotEditingError';
  readonly status = 409;
  readonly code = 'not_editing';

  constructor(editorName: string | undefined) {
    super(
      editorName === undefined
        ? 'You are no longer editing this map. Open the editor again.'
        : `${editorName} is editing the map now, so your last changes were not saved.`,
    );
  }
}

/** The draft was saved from somewhere else after this editor loaded it. */
export class DraftChangedError extends AppError {
  override readonly name = 'DraftChangedError';
  readonly status = 409;
  readonly code = 'draft_changed';

  constructor() {
    super('This map was changed somewhere else after you opened it. Load the latest map.');
  }
}

/** A shape is linked to a lot this HOA does not have: another HOA's, made up, or just removed. */
export class LotNotOnListError extends AppError {
  override readonly name = 'LotNotOnListError';
  readonly status = 409;
  readonly code = 'lot_not_on_list';

  constructor() {
    super('A lot on this map is not on your lot list any more. Load the latest map.');
  }
}

/** Each lot is on the map once. */
export class LotDrawnTwiceError extends AppError {
  override readonly name = 'LotDrawnTwiceError';
  readonly status = 409;
  readonly code = 'lot_drawn_twice';

  constructor(lotName: string) {
    super(`${lotName} is already on the map. A lot can be drawn once.`);
  }
}

/** A plan or a photo that this HOA does not have: another HOA's, made up, or deleted since. */
export class PictureGoneError extends AppError {
  override readonly name = 'PictureGoneError';
  readonly status = 409;
  readonly code = 'picture_gone';

  constructor() {
    super('A picture on this map is no longer here. Load the latest map and add it again.');
  }
}

/** The file storage was down, so the draft stays as it was. */
export class PictureNotSavedError extends AppError {
  override readonly name = 'PictureNotSavedError';
  readonly status = 503;
  readonly code = 'picture_not_saved';

  constructor() {
    super('We couldn’t save this picture, so your map is unchanged. Please try again.');
  }
}

/** A visitor's link has expired, or never was one. It says nothing about the HOA. */
export class VisitorLinkExpiredError extends AppError {
  override readonly name = 'VisitorLinkExpiredError';
  readonly status = 404;
  readonly code = 'visitor_link_expired';

  constructor() {
    super('This link has expired.');
  }
}

/** One link or one network address asked for the visitor view more than 30 times in a minute. */
export class TooManyVisitorRequestsError extends AppError {
  override readonly name = 'TooManyVisitorRequestsError';
  readonly status = 429;
  readonly code = 'too_many_visitor_requests';

  constructor() {
    super('This link was opened too many times. Try again in a minute.');
  }
}
