import { createContext, use } from 'react';
import type { OwnPlace } from './auth-api.ts';

export interface ChangeHoa {
  /** Opens another HOA of the person, at its first page. Call it only for one that is active. */
  readonly change: (place: OwnPlace) => void;
  /** The one that is being opened. */
  readonly changingTo: number | null;
  /** Why it did not work. The HOA that was open still is. */
  readonly error: Error | null;
  /** Forgets that error. */
  readonly reset: () => void;
}

export const ChangeHoaContext = createContext<ChangeHoa | null>(null);

/** Changing between the HOAs of the person who is signed in. */
export function useChangeHoa(): ChangeHoa {
  const change = use(ChangeHoaContext);
  if (change === null) {
    throw new Error('Only for pages inside `HoaPages`.');
  }
  return change;
}

/** What someone is in one of their HOAs, such as `Resident · Lot 9`. */
export function roleLine({ role, lotName }: Pick<OwnPlace, 'role' | 'lotName'>): string {
  const word = { hoa_admin: 'HOA Admin', hoa_member: 'Resident', security: 'Guard' }[role];
  return lotName === null ? word : `${word} · ${lotName}`;
}
