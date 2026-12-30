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

/** Passes are only checked at the gate where a guard is on duty (gate-check spec, "Guard not on duty"). */
export class NotOnDutyError extends AppError {
  override readonly name = 'NotOnDutyError';
  readonly status = 403;
  readonly code = 'not_on_duty';

  constructor() {
    super('You are not on duty at a gate. Choose your gate first.');
  }
}

/** More than 10 codes of no pass in 5 minutes (gate-check spec, "Guessing protection"). */
export class ScansPausedError extends AppError {
  override readonly name = 'ScansPausedError';
  readonly status = 429;
  readonly code = 'scans_paused';

  constructor(minutesLeft: number) {
    super(
      'There were too many wrong codes, so your admin has been told. ' +
        `You can scan again in ${String(minutesLeft)} ${minutesLeft === 1 ? 'minute' : 'minutes'}.`,
    );
  }
}

/** The guard checks an ID of every person (gate-check spec, "Fewer IDs than people"). The member may have changed the number. */
export class IdChecksIncompleteError extends AppError {
  override readonly name = 'IdChecksIncompleteError';
  readonly status = 409;
  readonly code = 'id_checks_incomplete';

  constructor(people: number) {
    super(
      `This pass is for ${people === 1 ? '1 person' : `${String(people)} people`} now. ` +
        'Scan it again, and check one ID for each person.',
    );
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

/** A member has as many passes as they can have at once (passes spec, "Active pass limit"). */
export class TooManyActivePassesError extends AppError {
  override readonly name = 'TooManyActivePassesError';
  readonly status = 409;
  readonly code = 'too_many_active_passes';

  constructor(active: number) {
    super(
      `You have ${String(active)} active passes, the most you can have at once. ` +
        'Cancel one, wait until one ends, or ask your HOA Admin for a higher limit.',
    );
  }
}

/** It ended, or was cancelled or rejected, maybe a moment ago. */
export class PassClosedError extends AppError {
  override readonly name = 'PassClosedError';
  readonly status = 409;
  readonly code = 'pass_closed';

  constructor() {
    super('This pass can’t be used any more, so it can’t be changed.');
  }
}

/** After check-in only the number of people can go up (passes spec, "Change or cancel a pass"). */
export class PassCheckedInError extends AppError {
  override readonly name = 'PassCheckedInError';
  readonly status = 409;
  readonly code = 'pass_checked_in';

  constructor() {
    super('The visitor has checked in. Now you can only raise the number of people.');
  }
}

/** What an admin approved for household staff stays as it is (household-staff spec, "Pause or stop"). */
export class StaffPassFixedError extends AppError {
  override readonly name = 'StaffPassFixedError';
  readonly status = 409;
  readonly code = 'staff_pass_fixed';

  constructor() {
    super('This pass can’t be changed. Stop it, and make a new one with the right days.');
  }
}
