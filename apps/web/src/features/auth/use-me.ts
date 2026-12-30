import { queryOptions } from '@tanstack/react-query';
import { ME_KEY } from '../../lib/query-client.ts';
import { fetchMe, fetchOwnAccount } from './auth-api.ts';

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
