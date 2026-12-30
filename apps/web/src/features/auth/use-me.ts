import { queryOptions } from '@tanstack/react-query';
import { ME_KEY, WAITING_COUNTS_KEY } from '../../lib/query-client.ts';
import { fetchMe, fetchOwnAccount, fetchWaitingCounts, type Me } from './auth-api.ts';

/** Who is signed in. Every page behind the sign-in reads it. */
export const meQuery = queryOptions({
  queryKey: ME_KEY,
  queryFn: ({ signal }) => fetchMe(signal),
});

/** Their name, email and ways of signing in, for the menu and the account page. */
export const ownAccountQuery = queryOptions({
  queryKey: ['own-account'],
  queryFn: ({ signal }) => fetchOwnAccount(signal),
});

const MINUTE_MS = 60_000;

/** The numbers in the menu of an HOA Admin. Others send things in while the app is open. */
export const waitingCountsQuery = queryOptions({
  queryKey: WAITING_COUNTS_KEY,
  queryFn: ({ signal }) => fetchWaitingCounts(signal),
  refetchInterval: MINUTE_MS,
});

/**
 * Product Owners and the admins of an HOA or an estate. They have a side menu,
 * and a sign-in code. The others have tabs.
 */
export function isAdminOf(me: Me | undefined): boolean {
  return (
    me?.isProductOwner === true ||
    me?.membership?.role === 'hoa_admin' ||
    me?.estate?.role === 'estate_admin'
  );
}
