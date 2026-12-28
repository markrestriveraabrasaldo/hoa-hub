import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiError } from './api-client.ts';

const MAX_RETRIES = 2;

/** Where the cache keeps who is signed in. */
export const ME_KEY = ['auth', 'me'] as const;

/** The one cache for data from the backend (WEB-3). It lives in memory only, never on the device. */
export function createQueryClient(): QueryClient {
  // When any request finds the session has ended, ask again who is signed in.
  // The answer sends the person to the sign-in page.
  const noticeSessionEnd = (error: Error): void => {
    if (error instanceof ApiError && error.code === 'not_signed_in') {
      void client.invalidateQueries({ queryKey: ME_KEY });
    }
  };
  const client = new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        if (query.queryKey[1] !== ME_KEY[1]) {
          noticeSessionEnd(error);
        }
      },
    }),
    mutationCache: new MutationCache({ onError: noticeSessionEnd }),
    defaultOptions: {
      queries: {
        // Asking again helps when the connection dropped, not when the backend said no.
        retry: (failures, error) =>
          failures < MAX_RETRIES && error instanceof ApiError && error.code === 'no_connection',
      },
    },
  });
  return client;
}
