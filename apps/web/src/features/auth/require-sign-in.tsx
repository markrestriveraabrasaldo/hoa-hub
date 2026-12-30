import { useQuery } from '@tanstack/react-query';
import { Navigate, Outlet } from 'react-router';
import { Button } from '../../components/button.tsx';
import { DoneSlips } from '../../components/done-slip.tsx';
import { Screen } from '../../components/screen.tsx';
import { Warning } from '../../components/slip.tsx';
import { Waiting } from '../../components/waiting.tsx';
import { ApiError } from '../../lib/api-client.ts';
import { generalError } from '../../lib/form.ts';
import { meQuery } from './use-me.ts';

/**
 * Wraps every page that needs a session. It only decides what to draw: the
 * backend checks the session again on every request.
 */
export function RequireSignIn() {
  const me = useQuery(meQuery);

  if (me.isPending) {
    return (
      <Screen title="HOA Hub">
        <Waiting />
      </Screen>
    );
  }
  // Checked before old data, so a session that ended leaves nothing on screen.
  if (me.error instanceof ApiError && me.error.code === 'not_signed_in') {
    return <Navigate to="/sign-in" replace />;
  }
  if (me.data === undefined) {
    return (
      <Screen title="HOA Hub">
        <Warning>{generalError(me.error, [])}</Warning>
        <Button kind="secondary" busy={me.isFetching} onPress={() => void me.refetch()}>
          Try again
        </Button>
      </Screen>
    );
  }
  return (
    <DoneSlips>
      <Outlet />
    </DoneSlips>
  );
}
