import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { IndexTabs } from '../../components/tabs.tsx';
import { fetchWaitingPasses } from './passes-api.ts';

export const WAITING_KEY = ['passes', 'waiting'];

/** The passes that wait for an HOA Admin, a page at a time. */
export function useWaitingPasses(page: number) {
  return useQuery({
    queryKey: [...WAITING_KEY, page],
    queryFn: ({ signal }) => fetchWaitingPasses(page, signal),
    placeholderData: keepPreviousData,
  });
}

/** The parts of Gate passes, and how many passes wait. */
export function PassTabs() {
  const { data } = useWaitingPasses(1);
  return (
    <IndexTabs
      label="Gate passes"
      tabs={[
        { to: '/gate-passes', label: 'To approve', count: data?.total },
        { to: '/gate-passes/lots', label: 'By lot' },
        { to: '/gate-passes/rules', label: 'Rules' },
        { to: '/gate-passes/log', label: 'Log' },
      ]}
    />
  );
}
