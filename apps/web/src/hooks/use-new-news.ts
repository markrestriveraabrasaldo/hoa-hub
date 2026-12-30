import { queryOptions, useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { apiGet } from '../lib/api-client.ts';

const MINUTE_MS = 60_000;

/** How many notifications came in since the person last looked, for the bell and the menus. */
export const newNewsQuery = queryOptions({
  queryKey: ['new-news'],
  queryFn: async ({ signal }) =>
    (await apiGet('notifications/new-count', z.object({ count: z.number() }), signal)).count,
  refetchInterval: MINUTE_MS,
});

/** No number for a guard or a Product Owner, who are told nothing in the app. */
export function useNewNews(isTold = true): number {
  return useQuery({ ...newNewsQuery, enabled: isTold }).data ?? 0;
}
