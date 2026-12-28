import { useQuery } from '@tanstack/react-query';
import { Navigate } from 'react-router';
import { Screen } from '../components/screen.tsx';
import { firstPage } from '../features/auth/require-role.tsx';
import { SignOutButton } from '../features/auth/sign-out-button.tsx';
import { meQuery } from '../features/auth/use-me.ts';

/** Sends each role to its first page. Stands in for the roles whose pages are not built yet. */
export function HomePage() {
  const { data: me } = useQuery(meQuery);
  const to = me === undefined ? null : firstPage(me);
  if (to !== null) {
    return <Navigate to={to} replace />;
  }
  return (
    <Screen title="HOA Hub">
      <p>You are signed in. The pages of your HOA are not built yet.</p>
      <SignOutButton />
    </Screen>
  );
}
