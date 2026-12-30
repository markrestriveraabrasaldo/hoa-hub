import { ButtonLink } from '../components/button.tsx';
import { Screen } from '../components/screen.tsx';
import { Warning } from '../components/slip.tsx';

/** Shown when a page fails to draw, instead of a blank screen (WEB-8). */
export function ProblemPage() {
  return (
    <Screen title="HOA Hub">
      <Warning>Something went wrong on this page.</Warning>
      <a href="/">Open HOA Hub again</a>
    </Screen>
  );
}

export function NotFoundPage() {
  return (
    <Screen title="Page not found">
      <p>There is no page at this address.</p>
      <ButtonLink kind="secondary" to="/">
        Go to HOA Hub
      </ButtonLink>
    </Screen>
  );
}
