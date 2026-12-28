import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Loaded } from '../../components/loaded.tsx';
import { Screen } from '../../components/screen.tsx';
import { BillList, LotStatement } from './bill-list.tsx';
import { fetchOwnBills } from './payments-api.ts';

/** What a member's own lot owes. */
export function BillsPage() {
  const [page, setPage] = useState(1);
  const own = useQuery({
    queryKey: ['bills', 'own', page],
    queryFn: ({ signal }) => fetchOwnBills(page, signal),
    placeholderData: keepPreviousData,
  });

  return (
    <Screen title="Bills" kicker={own.data?.lot.name}>
      <Loaded query={own}>
        {(bills) => (
          <>
            <LotStatement bills={bills} />
            <BillList bills={bills} page={page} onPage={setPage} />
          </>
        )}
      </Loaded>
    </Screen>
  );
}
