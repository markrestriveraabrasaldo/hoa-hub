/**
 * Which HOA the pages on the screen are about. `api-client.ts` says it with
 * every request, and the server refuses one that is about another HOA than the
 * one that is open (add-second-hoa, Decision 3). So nothing is ever saved in
 * the wrong HOA from an old tab. It chooses nothing: the server does.
 */
let shown: number | null = null;

export function pageHoa(): number | null {
  return shown;
}

/** Set with the answer about who is signed in, and by nothing else. Nothing for someone with no HOA. */
export function setPageHoa(hoaId: number | null): void {
  shown = hoaId;
}

/** In the address of an email or a notification: the HOA that it is about. */
const IN_ADDRESS = 'hoa';

/** The HOA that an address names. Whether the person is in it is for the caller to find out. */
export function hoaInAddress(search: string): number | null {
  const given = new URLSearchParams(search).get(IN_ADDRESS);
  return given !== null && /^\d{1,15}$/.test(given) ? Number(given) : null;
}

/** The same address without it. The rest stays, such as the page of a list. */
export function withoutHoa(search: string): string {
  const rest = new URLSearchParams(search);
  rest.delete(IN_ADDRESS);
  return rest.size === 0 ? '' : `?${rest.toString()}`;
}

export function addressIn(hoaId: number, path: string): string {
  return `${path}?${IN_ADDRESS}=${String(hoaId)}`;
}
