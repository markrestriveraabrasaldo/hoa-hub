/**
 * The errors a service may throw on purpose (API-10). One global filter turns
 * each into a response, so a service never builds a response itself.
 */
export abstract class AppError extends Error {}

/**
 * The thing asked for does not exist, as far as this caller may know. A row
 * that belongs to another HOA is reported this way too, never as "forbidden",
 * so an id from another HOA reveals nothing (design Decision 2).
 */
export class NotFoundError extends AppError {
  override readonly name = 'NotFoundError';

  constructor() {
    super('Not found.');
  }
}

/** Nobody is signed in, or the session has ended. */
export class UnauthenticatedError extends AppError {
  override readonly name = 'UnauthenticatedError';

  constructor() {
    super('Sign in to continue.');
  }
}

/** The caller is signed in, but their role does not allow this action. */
export class ForbiddenError extends AppError {
  override readonly name = 'ForbiddenError';

  constructor() {
    super('You are not allowed to do that.');
  }
}
