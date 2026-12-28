import { AppError } from '../errors/app-errors.js';

/** A guard only works at the gates they are assigned to (estates spec, "Guard not assigned to the gate"). */
export class NotAssignedToGateError extends AppError {
  override readonly name = 'NotAssignedToGateError';
  readonly status = 403;
  readonly code = 'not_assigned_to_gate';

  constructor() {
    super('You are not assigned to this gate. Ask your HOA Admin.');
  }
}
