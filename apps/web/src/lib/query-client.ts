import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './api-client.ts';

const MAX_RETRIES = 2;

/** The one cache for data from the backend (WEB-3). It lives in memory only, never on the device. */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Asking again helps when the connection dropped, not when the backend said no.
        retry: (failures, error) =>
          failures < MAX_RETRIES && error instanceof ApiError && error.code === 'no_connection',
      },
    },
  });
}
