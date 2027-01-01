/**
 * A page of the app for an email or a notification, with the HOA it is about
 * (add-second-hoa, Decision 11). Someone in several HOAs then gets to the right
 * one. The number is no secret and opens nothing. An estate has none to name.
 */
export function pageOf(path: string, hoaId: number | null): string {
  return hoaId === null ? path : `${path}?hoa=${String(hoaId)}`;
}
