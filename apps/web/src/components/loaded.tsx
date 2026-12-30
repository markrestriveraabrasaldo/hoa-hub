import type { UseQueryResult } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { ApiError } from '../lib/api-client.ts';
import { Button } from './button.tsx';
import styles from './loaded.module.css';
import { Warning } from './slip.tsx';
import { Waiting } from './waiting.tsx';

/** Asking again gives the same answer. */
const LASTING = new Set(['not_found', 'not_allowed']);

/** Shows what a query loaded, or that it is loading, or what went wrong with a way to try again (WEB-8). */
export function Loaded<T>({
  query,
  children,
}: {
  readonly query: UseQueryResult<T>;
  readonly children: (data: T) => ReactNode;
}) {
  // What was there already comes in with the page. The rest settles when it arrives.
  const [hadToWait] = useState(query.data === undefined);
  if (query.data !== undefined) {
    const shown = children(query.data);
    return hadToWait ? <div className={styles.settles}>{shown}</div> : shown;
  }
  if (query.isPending) {
    return <Waiting />;
  }
  if (query.error instanceof ApiError && LASTING.has(query.error.code)) {
    return (
      <Warning>
        {query.error.code === 'not_found'
          ? 'This isn’t here. It may have been removed, or the link is wrong.'
          : query.error.message}
      </Warning>
    );
  }
  return (
    <>
      <Warning>
        {query.error instanceof ApiError
          ? query.error.message
          : 'Something went wrong. Please try again.'}
      </Warning>
      <Button kind="secondary" busy={query.isFetching} onPress={() => void query.refetch()}>
        Try again
      </Button>
    </>
  );
}
