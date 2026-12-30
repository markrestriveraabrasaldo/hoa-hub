import { Outlet } from 'react-router';
import { useOpenApp } from '../lib/opening.ts';

/** Around the pages that need no session, which can show at once. */
export function PublicPages() {
  useOpenApp();
  return <Outlet />;
}
