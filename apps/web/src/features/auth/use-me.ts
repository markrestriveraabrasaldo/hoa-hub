import { queryOptions } from '@tanstack/react-query';
import type { HoaFeature } from '../../lib/hoa-features.ts';
import { pageHoa, setPageHoa } from '../../lib/page-hoa.ts';
import { ME_KEY, WAITING_COUNTS_KEY } from '../../lib/query-client.ts';
import {
  fetchMe,
  fetchOwnAccount,
  fetchWaitingCounts,
  type Me,
  type OwnPlace,
} from './auth-api.ts';

/** Who is signed in. Every page behind the sign-in reads it. */
export const meQuery = queryOptions({
  queryKey: ME_KEY,
  queryFn: async ({ signal, client }) => {
    const me = await fetchMe(signal);
    const hoaId = me.membership?.hoaId ?? null;
    if (pageHoa() !== null && pageHoa() !== hoaId) {
      // Another HOA is open now. Nothing of the one before may show in it (add-second-hoa, Decision 4).
      client.removeQueries({ predicate: ({ queryKey }) => queryKey[1] !== ME_KEY[1] });
    }
    setPageHoa(hoaId);
    return me;
  },
});

/** Their name, email and ways of signing in, for the menu and the account page. */
export const ownAccountQuery = queryOptions({
  queryKey: ['own-account'],
  queryFn: ({ signal }) => fetchOwnAccount(signal),
});

/** Whether the HOA of whoever is signed in has the feature on. An estate and a Product Owner have no switches. */
export function hasFeature(me: Me | undefined, feature: HoaFeature): boolean {
  return me?.membership?.features.includes(feature) ?? true;
}

/** An admin in any of their HOAs needs the sign-in code, whichever one is open. */
export function needsSignInCode(me: Me | undefined): boolean {
  return isAdminOf(me) || me?.places.some(isAdminPlace) === true;
}

function isAdminPlace({ role, status }: OwnPlace): boolean {
  return role === 'hoa_admin' && status === 'active';
}

const MINUTE_MS = 60_000;

/** The numbers in the menu of an HOA Admin. Others send things in while the app is open. */
export const waitingCountsQuery = queryOptions({
  queryKey: WAITING_COUNTS_KEY,
  queryFn: ({ signal }) => fetchWaitingCounts(signal),
  refetchInterval: MINUTE_MS,
});

/**
 * Product Owners and the admins of the open HOA or an estate. They have a side
 * menu. The others have tabs.
 */
export function isAdminOf(me: Me | undefined): boolean {
  return (
    me?.isProductOwner === true ||
    me?.membership?.role === 'hoa_admin' ||
    me?.estate?.role === 'estate_admin'
  );
}
