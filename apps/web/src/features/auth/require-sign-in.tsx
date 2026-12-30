import { useQuery } from '@tanstack/react-query';
import { Navigate, Outlet } from 'react-router';
import { DoneSlips } from '../../components/done-slip.tsx';
import { Problem, useProblem } from '../../components/problem.tsx';
import { Screen } from '../../components/screen.tsx';
import { StatePage } from '../../components/state-page.tsx';
import { Waiting } from '../../components/waiting.tsx';
import { ApiError } from '../../lib/api-client.ts';
import { useOpenApp } from '../../lib/opening.ts';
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
    return <Navigate to="/sign-in" replace />;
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
      <Outlet />
    </DoneSlips>
  );
}
