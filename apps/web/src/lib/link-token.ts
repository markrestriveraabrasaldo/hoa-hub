/** The link a visitor opens, and the QR code of a pass holds. */
export function visitorLink(token: string): string {
  return `${window.location.origin}/visit#token=${token}`;
}

/** The secret in a link we send or a visitor is given. It sits after the `#`, which is never sent to a server. */
export function tokenFromHash(hash: string): string | null {
  return new URLSearchParams(hash.slice(1)).get('token');
}
