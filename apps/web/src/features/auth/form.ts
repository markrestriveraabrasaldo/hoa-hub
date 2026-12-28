import { ApiError } from '../../lib/api-client.ts';

/** A text field's value from a submitted form. */
export function textOf(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
}

/** The problem with one field, to show beside it. */
export function fieldError(error: Error | null, field: string): string | undefined {
  return error instanceof ApiError
    ? error.fields.find((problem) => problem.field === field)?.message
    : undefined;
}

/** What to say about an error as a whole. Nothing when it is already shown beside a field. */
export function generalError(error: Error | null, shownFields: readonly string[]): string | null {
  if (error === null) {
    return null;
  }
  if (!(error instanceof ApiError)) {
    return 'Something went wrong. Please try again.';
  }
  const allShown =
    error.fields.length > 0 && error.fields.every(({ field }) => shownFields.includes(field));
  return allShown ? null : error.message;
}

/** The secret in an emailed link. It sits after the `#`, which is never sent to a server. */
export function tokenFromHash(hash: string): string | null {
  return new URLSearchParams(hash.slice(1)).get('token');
}
