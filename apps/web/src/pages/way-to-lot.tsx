import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Loaded } from '../components/loaded.tsx';

const loadWay = () => import('../features/map/lot-way.tsx');

/**
 * Loads the map engine for the way to a lot. It is large, and at a gate the
 * rest of the page matters more: that shows first, and stays when the map can't load.
 */
export function WayToLot({
  children,
}: {
  readonly children: (parts: Awaited<ReturnType<typeof loadWay>>) => ReactNode;
}) {
  const way = useQuery({
    queryKey: ['way-to-lot'],
    queryFn: loadWay,
    networkMode: 'always',
    structuralSharing: false,
    staleTime: Infinity,
  });
  return <Loaded query={way}>{children}</Loaded>;
}
