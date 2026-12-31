import { useQuery } from '@tanstack/react-query';
import { lazy, Suspense, useState } from 'react';
import { Navigate, Outlet, useMatch } from 'react-router';
import { meQuery } from '../features/auth/use-me.ts';
import { siteQuery } from '../hooks/use-site.ts';
import { ApiError } from '../lib/api-client.ts';

/** The home page is large, and only people who are not signed in see it (WEB-13). */
const FrontPage = lazy(async () => ({
  default: (await import('../features/site/front-page.tsx')).FrontPage,
}));

/** An app that was installed opens in a window of its own. iPhones say so in their own way. */
function isInstalledApp(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    ('standalone' in navigator && navigator.standalone === true)
  );
}

/**
 * Decides what `/` is (add-public-pages). Someone who is not signed in gets
 * the public home page, once a Product Owner has put it live. Everyone else,
 * and every other address, goes on to the pages behind the sign-in, which send
 * a person without a session to the sign-in form.
 */
export function FrontDoor() {
  const isFrontDoor = useMatch('/') !== null && !isInstalledApp();
  const me = useQuery({ ...meQuery, enabled: isFrontDoor });
  const saysSignedOut = me.error instanceof ApiError && me.error.code === 'not_signed_in';
  // Coming back to the tab asks again who is signed in, and until the answer is there the
  // last one is gone. The home page stays meanwhile, or it would start over from its top.
  const [wasSignedOut, setWasSignedOut] = useState(false);
  const holds = isFrontDoor && (me.isPending ? wasSignedOut : saysSignedOut);
  if (holds !== wasSignedOut) {
    setWasSignedOut(holds);
  }
  const isSignedOut = holds;
  const site = useQuery({ ...siteQuery, enabled: isSignedOut });

  if (!isSignedOut) {
    return <Outlet />;
  }
  if (site.data === undefined && !site.isError) {
    // The gate of `index.html` is still closed. The page opens it.
    return null;
  }
  if (site.data === undefined || site.data === null) {
    // Not live yet, or the backend did not answer: the sign-in form says the rest.
    return <Navigate to="/sign-in" replace />;
  }
  return (
    <Suspense fallback={null}>
      <FrontPage content={site.data.content} />
    </Suspense>
  );
}
