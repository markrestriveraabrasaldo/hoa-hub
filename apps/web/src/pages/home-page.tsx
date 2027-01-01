import { useQuery } from '@tanstack/react-query';
import { Navigate } from 'react-router';
import { firstPage } from '../features/auth/require-role.tsx';
import { OwnRequestPage } from '../features/auth/own-request-page.tsx';
import { meQuery } from '../features/auth/use-me.ts';

/**
 * Sends each role to its first page. Someone with no place in an HOA sees how their
 * request to join is doing.
 */
export function HomePage() {
  const { data: me } = useQuery(meQuery);
  const to = me === undefined ? null : firstPage(me);
  return to === null ? <OwnRequestPage /> : <Navigate to={to} replace />;
}
