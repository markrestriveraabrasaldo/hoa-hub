import { Screen } from '../components/screen.tsx';
import { SignOutButton } from '../features/auth/sign-out-button.tsx';

/** Stands in until the first page behind the sign-in is built. */
export function HomePage() {
  return (
    <Screen title="HOA Hub">
      <p>You are signed in. The pages of your HOA are not built yet.</p>
      <SignOutButton />
    </Screen>
  );
}
