import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { Loaded } from './loaded.tsx';
import { Row, Rows } from './rows.tsx';

const LOTS = ['lots'];

/** Its request is never answered, so the test says when the list is there. */
function Lots() {
  const lots = useQuery({
    queryKey: LOTS,
    queryFn: () => new Promise<readonly string[]>(() => undefined),
  });
  return (
    <Loaded query={lots}>
      {(names) => (
        <Rows label="Lots">
          {names.map((name) => (
            <Row key={name} title={name} />
          ))}
        </Rows>
      )}
    </Loaded>
  );
}

it('shows soft lines while a list loads, and then the list in their place', async () => {
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <Lots />
    </QueryClientProvider>,
  );

  const waiting = screen.getByRole('status');
  // The words are for a screen reader. The lines after them are what one sees.
  expect(waiting).toHaveTextContent('Loading…');
  expect(waiting.children).toHaveLength(5);

  act(() => {
    client.setQueryData(LOTS, ['Phase 1, Lot 1', 'Phase 1, Lot 2']);
  });

  expect(await screen.findAllByRole('listitem')).toHaveLength(2);
  expect(screen.queryByRole('status')).toBeNull();
});
