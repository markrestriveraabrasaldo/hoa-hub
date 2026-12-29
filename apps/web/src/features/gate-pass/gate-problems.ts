import { ApiError } from '../../lib/api-client.ts';

/** Reasons that trying again does not change. Anything else is a failure on the way. */
const FINAL = ['id_checks_incomplete', 'not_on_duty', 'scans_paused', 'invalid_input'];

/** Without an answer it may have been saved or not. Trying again is safe either way. */
export function notSavedText(error: Error): string {
  return error instanceof ApiError && FINAL.includes(error.code)
    ? error.message
    : 'Not saved, try again.';
}
