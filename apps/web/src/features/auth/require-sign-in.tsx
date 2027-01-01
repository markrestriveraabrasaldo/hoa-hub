import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { DoneSlips } from '../../components/done-slip.tsx';
import { Problem, useProblem } from '../../components/problem.tsx';
import { Screen } from '../../components/screen.tsx';
import { StatePage } from '../../components/state-page.tsx';
import { Waiting } from '../../components/waiting.tsx';
import { keepForAfterSignIn } from '../../lib/after-sign-in.ts';
import { ApiError } from '../../lib/api-client.ts';
import { useOpenApp } from '../../lib/opening.ts';
import { FROM_NOTIFICATION } from '../../lib/phone-news.ts';
import { AskAboutNotifications } from './notifications-card.tsx';
import { SignInCodePage } from './sign-in-code-page.tsx';
import { meQuery } from './use-me.ts';

/**
 * Wraps every page that needs a session. It only decides what to draw: the
 * backend checks the session again on every request.
 */
export function RequireSignIn() {
  const me = useQuery(meQuery);
  const problem = useProblem(me);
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
    <DoneSlips>
      <AskAboutNotifications me={me.data}>
        <Outlet />
      </AskAboutNotifications>
    </DoneSlips>
  );
}

/** Someone who tapped a notification gets to its page after they have signed in. */
function ToSignIn() {
  const { pathname, hash } = useLocation();
  const isFromTap = hash === FROM_NOTIFICATION;
  useEffect(() => {
    if (isFromTap) {
      keepForAfterSignIn(pathname);
    }
  }, [isFromTap, pathname]);
  return <Navigate to="/sign-in" replace />;
}
