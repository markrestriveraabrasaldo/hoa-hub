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
