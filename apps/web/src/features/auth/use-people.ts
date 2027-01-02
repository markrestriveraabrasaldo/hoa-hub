import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { fetchMembers, type MemberGroup } from './member-api.ts';
import { PEOPLE_KEY } from './people-action.tsx';
import { placesQuery } from './places.ts';

/** One group of people of the HOA or estate, a page at a time. */
export function usePeople(group: MemberGroup, isShown = true) {
  const [page, setPage] = useState(1);
  const people = useQuery({
    queryKey: [...PEOPLE_KEY, group, page],
    queryFn: ({ signal }) => fetchMembers(group, page, signal),
    placeholderData: keepPreviousData,
    enabled: isShown,
  });
  return { page, setPage, people };
}

/** The same with the villages and phases they live in, which only an HOA has. */
export function usePeopleByPlace(group: 'residents' | 'removed', search: string) {
  const [page, setPage] = useState(1);
  const people = useQuery({
    queryKey: [...PEOPLE_KEY, 'by-place', group, search, page],
    // Together, so that nobody moves to another heading while someone reaches for them.
    queryFn: async ({ signal, client }) => {
      const [list, places] = await Promise.all([
        fetchMembers(group, page, signal, search),
        client.fetchQuery(placesQuery),
      ]);
      return { ...list, places: places.items };
    },
    placeholderData: keepPreviousData,
  });
  return { page, setPage, people };
}
