import { useQuery } from '@tanstack/react-query';
import { DeskPage } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { IndexTabs } from '../../components/tabs.tsx';
import { Balances } from './balances.tsx';
import { ChargeForm } from './charge-form.tsx';
import { MonthlyDues } from './dues-settings.tsx';
import { fetchDuesSettings, SETTINGS_KEY } from './payments-api.ts';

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
