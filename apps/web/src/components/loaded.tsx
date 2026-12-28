import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { ApiError } from '../lib/api-client.ts';
import { Button } from './button.tsx';
import { Warning } from './slip.tsx';

/** Shows what a query loaded, or that it is loading, or what went wrong with a way to try again (WEB-8). */
export function Loaded<T>({
  query,
  children,
}: {
  readonly query: UseQueryResult<T>;
  readonly children: (data: T) => ReactNode;
}) {
  if (query.data !== undefined) {
    return children(query.data);
  }
  if (query.isPending) {
    return <output>Loading…</output>;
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
