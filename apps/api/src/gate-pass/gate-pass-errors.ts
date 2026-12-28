import { AppError } from '../errors/app-errors.js';

/** A guard only works at the gates they are assigned to (estates spec, "Guard not assigned to the gate"). */
export class NotAssignedToGateError extends AppError {
  override readonly name = 'NotAssignedToGateError';
  readonly status = 403;
  readonly code = 'not_assigned_to_gate';

  constructor() {
    super('You are not assigned to this gate. Ask your admin.');
  }
}

/** Another admin decided first, or the pass started before anyone did. */
export class PassNotWaitingError extends AppError {
  override readonly name = 'PassNotWaitingError';
  readonly status = 409;
  readonly code = 'pass_not_waiting';

  constructor() {
    super('This pass no longer waits for approval. Nothing was changed.');
  }
}
