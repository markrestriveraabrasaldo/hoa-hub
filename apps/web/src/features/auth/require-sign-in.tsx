import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { DoneSlips } from '../../components/done-slip.tsx';
import { Problem, useProblem } from '../../components/problem.tsx';
import { Screen } from '../../components/screen.tsx';
import { StatePage } from '../../components/state-page.tsx';
import { Waiting } from '../../components/waiting.tsx';
import { keepForAfterSignIn } from '../../lib/after-sign-in.ts';
import { ApiError } from '../../lib/api-client.ts';
import { useOpenApp } from '../../lib/opening.ts';
import { addressIn, hoaInAddress } from '../../lib/page-hoa.ts';
import { FROM_NOTIFICATION } from '../../lib/phone-news.ts';
import { AskAfterSignIn } from './ask-after-sign-in.tsx';
import { HoaPages } from './open-hoa-pages.tsx';
import { SignInCodePage } from './sign-in-code-page.tsx';
import { meQuery } from './use-me.ts';

/**
 * Wraps every page that needs a session. It only decides what to draw: the
 * backend checks the session again on every request.
 */
export function RequireSignIn() {
  return (
    // Around it all, so that what it says stays while another HOA opens.
    <DoneSlips>
      <SignedIn />
    </DoneSlips>
  );
}

function SignedIn() {
  const me = useQuery(meQuery);
  const problem = useProblem(me);
  // Here, so that opening another HOA does not ask for more.
  const [hasAsked, setHasAsked] = useState(false);
  useOpenApp(me.data !== undefined || problem !== null);

  // Checked before old data, so a session that ended leaves nothing on screen.
  if (me.error instanceof ApiError && me.error.code === 'not_signed_in') {
    return <ToSignIn />;
  }
  if (problem !== null) {
    return (
      <StatePage title="HOA Hub">
        <Problem
          isWhole
          isPage
          error={problem}
          busy={me.isFetching}
          onRetry={() => void me.refetch()}
        />
      </StatePage>
    );
  }
  if (me.data === undefined) {
    return (
      <Screen title="HOA Hub">
        <Waiting />
      </Screen>
    );
  }
  if (me.data.codeStep !== null) {
    return <SignInCodePage step={me.data.codeStep} />;
  }
  return (
    <HoaPages me={me.data}>
      <AskAfterSignIn
        me={me.data}
        hasAsked={hasAsked}
        onAsked={() => {
          setHasAsked(true);
        }}
      >
        <Outlet />
      </AskAfterSignIn>
    </HoaPages>
  );
}

/** Someone who tapped a notification, or a link that names an HOA, gets to its page after they have signed in. */
function ToSignIn() {
  const { pathname, search, hash } = useLocation();
  const hoaId = hoaInAddress(search);
  const isKept = hash === FROM_NOTIFICATION || hoaId !== null;
  useEffect(() => {
    if (isKept) {
      keepForAfterSignIn(hoaId === null ? pathname : addressIn(hoaId, pathname));
    }
  }, [isKept, hoaId, pathname]);
  return <Navigate to="/sign-in" replace />;
}
