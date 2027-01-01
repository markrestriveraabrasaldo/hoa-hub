import { queryOptions, useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { apiGet } from '../lib/api-client.ts';

const MINUTE_MS = 60_000;

/** How many announcements the person has not had on their screen yet, for the number on the News tab. */
export const newPostsQuery = queryOptions({
  queryKey: ['new-posts'],
  queryFn: async ({ signal }) =>
    (await apiGet('announcements/new-count', z.object({ count: z.number() }), signal)).count,
  // Only for members and guards, whose sessions have no idle limit, as for the bell.
  refetchInterval: MINUTE_MS,
});

/** No number where the HOA has announcements off, or for someone who has no News tab. */
export function useNewPosts(hasTab: boolean): number {
  return useQuery({ ...newPostsQuery, enabled: hasTab }).data ?? 0;
}
