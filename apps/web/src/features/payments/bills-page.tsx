import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { BellLink } from '../../components/bell-link.tsx';
import { ButtonLink } from '../../components/button.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Columns, Screen } from '../../components/screen.tsx';
import { IndexTabs } from '../../components/tabs.tsx';
import { BillList, LotStatement } from './bill-list.tsx';
import { CreditBack } from './credit-back.tsx';
import { ToPay } from './to-pay.tsx';
import { PaymentList } from './payment-list.tsx';
import { RefundList } from './refund-list.tsx';
import { fetchOwnBills } from './payments-api.ts';

const TABS = [
  { to: '/bills', label: 'Bills' },
  { to: '/bills/payments', label: 'Payments' },
];

/** What a member's own lot owes, and what was paid for it. */
export function BillsPage({ shown }: { readonly shown: 'bills' | 'payments' }) {
  const [page, setPage] = useState(1);
  const own = useQuery({
    queryKey: ['bills', 'own', page],
    queryFn: ({ signal }) => fetchOwnBills(page, signal),
    placeholderData: keepPreviousData,
  });

  return (
    <Screen title="Bills" kicker={own.data?.lot.name} action={<BellLink />}>
      <Loaded query={own} shape="statement">
        {(bills) => (
          <Columns
            first={
              <LotStatement bills={bills}>
                <ToPay bills={bills} />
                <ButtonLink to="/bills/pay">Submit a payment</ButtonLink>
                <CreditBack bills={bills} />
              </LotStatement>
            }
          >
            <IndexTabs label="Bills and payments" tabs={TABS} />
            {shown === 'bills' ? (
              <BillList bills={bills} page={page} onPage={setPage} />
            ) : (
              <>
                <PaymentList lotId={bills.lot.id} detailsAt="/bills/payments" />
                <RefundList lotId={bills.lot.id} />
              </>
            )}
          </Columns>
        )}
      </Loaded>
    </Screen>
  );
}
