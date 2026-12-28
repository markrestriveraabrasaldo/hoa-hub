/** The secret in an emailed link. It sits after the `#`, which is never sent to a server. */
export function tokenFromHash(hash: string): string | null {
  return new URLSearchParams(hash.slice(1)).get('token');
}
