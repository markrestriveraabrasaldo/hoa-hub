import { useState } from 'react';
import { ApiError } from '../lib/api-client.ts';
import { Button } from './button.tsx';
import styles from './problem.module.css';
import { Warning } from './slip.tsx';
import { StateMessage } from './state-message.tsx';

/** What went wrong, until there is an answer. A query forgets its error while it asks again. */
export function useProblem({
  data,
  error,
}: {
  readonly data: unknown;
  readonly error: Error | null;
}): Error | null {
  const [last, setLast] = useState(error);
  if (error !== null && error !== last) {
    setLast(error);
  }
  return data === undefined ? (error ?? last) : null;
}

interface ProblemProps {
  readonly error: Error;
  readonly busy: boolean;
  readonly onRetry: () => void;
  /** Nothing else on the page could load either, so it says more than a slip does. */
  readonly isWhole?: boolean;
  /** There is no page around it, so its title is the page's. */
  readonly isPage?: boolean;
}

/** Why something could not load, with a way to try again (WEB-8). */
export function Problem({ error, busy, onRetry, isWhole = false, isPage = false }: ProblemProps) {
  const code = error instanceof ApiError ? error.code : 'unexpected';
  if (isWhole && code === 'no_answer') {
    return (
      <div role="alert" className={styles.problem}>
        <StateMessage kind="waiting" title="Still starting up" isPage={isPage}>
          This can take a minute. The page opens by itself.
        </StateMessage>
      </div>
    );
  }
  const again = (
    <Button kind="secondary" busy={busy} onPress={onRetry}>
      {busy ? 'Trying again…' : 'Try again'}
    </Button>
  );
  if (isWhole && code === 'no_connection') {
    return (
      <div className={styles.problem}>
        <div role="alert">
          <StateMessage kind="offline" title="No connection" isPage={isPage}>
            Check your internet. This page opens by itself when you are back online.
          </StateMessage>
        </div>
        <div className={styles.button}>{again}</div>
      </div>
    );
  }
  return (
    <>
      <Warning>
        {isWhole && code === 'unexpected'
          ? 'This page could not load. Your information is safe.'
          : error instanceof ApiError
            ? error.message
            : 'Something went wrong. Please try again.'}
      </Warning>
      <div className={styles.again}>{again}</div>
    </>
  );
}
