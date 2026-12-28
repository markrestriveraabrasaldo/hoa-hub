/**
 * The errors a service may throw on purpose (API-10). One global filter turns
 * each into a response, so a service never builds a response itself.
 *
 * `status` is the HTTP status. `code` is a short fixed word the PWA can
 * switch on. The message is one plain sentence a person can read.
 */
export abstract class AppError extends Error {
  abstract readonly status: number;
  abstract readonly code: string;
}

/**
 * The thing asked for does not exist, as far as this caller may know. A row
 * that belongs to another HOA is reported this way too, never as "forbidden",
 * so an id from another HOA reveals nothing (design Decision 2).
 */
export class NotFoundError extends AppError {
  override readonly name = 'NotFoundError';
  readonly status = 404;
  readonly code = 'not_found';

  constructor() {
    super('Not found.');
  }
}

/** Nobody is signed in, or the session has ended. */
export class UnauthenticatedError extends AppError {
  override readonly name = 'UnauthenticatedError';
  readonly status = 401;
  readonly code = 'not_signed_in';

  constructor() {
    super('Sign in to continue.');
  }
}

/** The caller is signed in, but their role does not allow this action. */
export class ForbiddenError extends AppError {
  override readonly name = 'ForbiddenError';
  readonly status = 403;
  readonly code = 'not_allowed';

  constructor() {
    super('You are not allowed to do that.');
  }
}

/** What is wrong with one field of a request, to show beside that field (WEB-9). */
export interface FieldProblem {
  /** The field's name, or an empty string when the problem is not about one field. */
  readonly field: string;
  readonly message: string;
}

/** The request's body, query or path did not pass its schema (API-5). */
export class InvalidInputError extends AppError {
  override readonly name = 'InvalidInputError';
  readonly status = 400;
  readonly code = 'invalid_input';

  constructor(readonly fields: readonly FieldProblem[]) {
    super('Check the details and try again.');
  }
}
