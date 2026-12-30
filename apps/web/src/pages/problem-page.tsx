import { Button, ButtonLink } from '../components/button.tsx';
import { StateMessage } from '../components/state-message.tsx';
import { StatePage } from '../components/state-page.tsx';
import { useOpenApp } from '../lib/opening.ts';

/** Shown when a page fails to draw, instead of a blank screen (WEB-8). */
export function ProblemPage() {
  useOpenApp();
  return (
    <StatePage title="This page stopped working">
      <StateMessage kind="broken" title="This page stopped working" isPage>
        The problem is on our side. Your information is safe.
      </StateMessage>
      <Button
        kind="secondary"
        onPress={() => {
          window.location.reload();
        }}
      >
        Open it again
      </Button>
    </StatePage>
  );
}

export function NotFoundPage() {
  useOpenApp();
  return (
    <StatePage title="Page not found">
      <StateMessage kind="lost" title="Page not found" isPage>
        The link may be old, or it was typed wrong.
      </StateMessage>
      <ButtonLink kind="secondary" to="/">
        Go to the first page
      </ButtonLink>
    </StatePage>
  );
}
