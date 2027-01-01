import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Navigate } from 'react-router';
import { firstPage } from '../features/auth/require-role.tsx';
import { OwnRequestPage } from '../features/auth/own-request-page.tsx';
import { meQuery } from '../features/auth/use-me.ts';
import { forgetPageAfterSignIn, pageAfterSignIn } from '../lib/after-sign-in.ts';

/**
 * Sends each role to its first page, or to the page of the notification they
 * tapped before they signed in. Someone with no place in an HOA sees how their
 * request to join is doing.
 */
export function HomePage() {
  const { data: me } = useQuery(meQuery);
  const [tapped] = useState(pageAfterSignIn);
  useEffect(forgetPageAfterSignIn, []);
  const to = me === undefined ? null : firstPage(me);
  return to === null ? <OwnRequestPage /> : <Navigate to={tapped ?? to} replace />;
}
