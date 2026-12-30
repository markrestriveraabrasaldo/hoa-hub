import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { DeskPage, Sheet } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Pager, Row, RowLink, Rows } from '../../components/rows.tsx';
import { IndexTabs } from '../../components/tabs.tsx';
import { TextField } from '../../components/text-field.tsx';
import { useSettled } from '../../hooks/use-settled.ts';
import { formatAmount } from '../../lib/money.ts';
import { PAGE_SIZE } from '../../lib/paging.ts';
import { ChargeForm } from './charge-form.tsx';
import { MonthlyDues } from './dues-settings.tsx';
import ticket from './dues.module.css';
import styles from './payments.module.css';
import { fetchDuesSettings, fetchLotBalances, SETTINGS_KEY } from './payments-api.ts';

const TABS = [
  { to: '/dues', label: 'Balances' },
  { to: '/dues/monthly', label: 'Monthly dues' },
  { to: '/dues/charge', label: 'Charge every lot' },
];

/** What an HOA charges, and what each lot owes, one part at a time. */
export function DuesPage({ part }: { readonly part: 'balances' | 'monthly' | 'charge' }) {
  // Also for the preview of a charge, which needs the currency.
  const settings = useQuery({
    queryKey: SETTINGS_KEY,
    queryFn: ({ signal }) => fetchDuesSettings(signal),
    enabled: part !== 'balances',
  });

  return (
    <DeskPage title="Dues" summary="What each lot pays, and what it still owes">
      <IndexTabs label="Dues" tabs={TABS} />
      {part === 'balances' ? <Balances /> : null}
      {part === 'monthly' ? (
        <Loaded query={settings}>{(loaded) => <MonthlyDues settings={loaded} />}</Loaded>
      ) : null}
      {part === 'charge' ? (
        <ChargeForm lot={null} currency={settings.data?.currency ?? null} />
      ) : null}
    </DeskPage>
  );
}

function Balances() {
  const [typed, setTyped] = useState('');
  const [page, setPage] = useState(1);
  const search = useSettled(typed.trim());
  const balances = useQuery({
    queryKey: ['lot-balances', search, page],
    queryFn: ({ signal }) => fetchLotBalances(search, page, signal),
    placeholderData: keepPreviousData,
  });

  return (
    <Sheet title="Balance of each lot">
      <TextField
        label="Search lots"
        name="search"
        type="search"
        autoComplete="off"
        placeholder="Lot number or phase"
        onType={(text) => {
          setTyped(text);
          setPage(1);
        }}
      />
      <Loaded query={balances}>
        {({ items, total }) => (
          <>
            {total > 0 ? null : (
              <p className={styles.intro}>
                {search === '' ? 'No lots yet.' : 'No lot matches your search.'}
              </p>
            )}
            <Rows label="Balances">
              {items.map(({ id, name, balance, credit, currency }) => (
                <Row
                  key={id}
                  title={name}
                  amount={formatAmount(balance, currency)}
                  isQuiet={balance === 0}
                  {...(credit === 0 ? {} : { line: `${formatAmount(credit, currency)} credit` })}
                  end={<RowLink to={`/dues/lots/${String(id)}`} label={`Bills of ${name}`} />}
                >
                  <p className={balance > 0 ? ticket.owes : styles.helper}>
                    {balance > 0 ? 'Still owes' : 'Nothing owed'}
                  </p>
                </Row>
              ))}
            </Rows>
            <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
          </>
        )}
      </Loaded>
    </Sheet>
  );
}
