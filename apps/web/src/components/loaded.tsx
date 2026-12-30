import type { UseQueryResult } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { ApiError } from '../lib/api-client.ts';
import styles from './loaded.module.css';
import { usePagePart } from './page-problem.tsx';
import { Problem, useProblem } from './problem.tsx';
import { Warning } from './slip.tsx';
import { type Shape, Waiting } from './waiting.tsx';

/** Asking again gives the same answer. */
const LASTING = new Set(['not_found', 'not_allowed']);

/** Shows what a query loaded, or that it is loading, or what went wrong with a way to try again (WEB-8). */
export function Loaded<T>({
  query,
  shape = 'rows',
  children,
}: {
  readonly query: UseQueryResult<T>;
  /** What it looks like while it loads. */
  readonly shape?: Shape;
  readonly children: (data: T) => ReactNode;
}) {
  // What was there already comes in with the page. The rest settles when it arrives.
  const [hadToWait] = useState(query.data === undefined);
  const problem = useProblem(query);
  const isLasting = problem instanceof ApiError && LASTING.has(problem.code);
  const { isWhole, isShared } = usePagePart({
    error: isLasting ? null : problem,
    busy: query.isFetching,
    retry: query.refetch,
  });
  if (query.data !== undefined) {
    const shown = children(query.data);
    return hadToWait ? (
      <div className={shape === 'rows' ? `${styles.fills} ${styles.settles}` : styles.fills}>
        {shown}
      </div>
    ) : (
      shown
    );
  }
  if (problem === null) {
    return <Waiting shape={shape} />;
  }
  if (isLasting) {
    return (
      <Warning>
        {problem.code === 'not_found'
          ? 'This isn’t here. It may have been removed, or the link is wrong.'
          : problem.message}
      </Warning>
    );
  }
  return isShared ? null : (
    <Problem
      error={problem}
      busy={query.isFetching}
      isWhole={isWhole}
      onRetry={() => void query.refetch()}
    />
  );
}
