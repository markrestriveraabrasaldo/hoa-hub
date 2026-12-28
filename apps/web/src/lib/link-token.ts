/** The secret in a link we send or a visitor is given. It sits after the `#`, which is never sent to a server. */
export function tokenFromHash(hash: string): string | null {
  return new URLSearchParams(hash.slice(1)).get('token');
}
