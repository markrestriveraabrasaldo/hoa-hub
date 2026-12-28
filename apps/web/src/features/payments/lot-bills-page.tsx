import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { Button } from '../../components/button.tsx';
import { ChoiceField } from '../../components/choice-field.tsx';
import { DeskPage, Sheet, Sheets } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Row, Rows } from '../../components/rows.tsx';
import { Confirmation, Warning } from '../../components/slip.tsx';
import { TextField } from '../../components/text-field.tsx';
import { formatMonth, nextMonths } from '../../lib/dates.ts';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { formatAmount } from '../../lib/money.ts';
import { BillList, LotStatement } from './bill-list.tsx';
import { ChargeForm } from './charge-form.tsx';
import { PaymentList } from './payment-list.tsx';
import { RecordForm } from './record-form.tsx';
import { RefundForm } from './refund-form.tsx';
import { RefundList } from './refund-list.tsx';
import styles from './payments.module.css';
import {
  fetchCustomAmounts,
  fetchLotBills,
  removeCustomAmount,
  setCustomAmount,
} from './payments-api.ts';

const FIELDS = ['monthlyAmount', 'startsOn'];
const MONTHS_AHEAD = 12;

/** One lot's bills, for an HOA Admin, with what they can change about them. */
export function LotBillsPage() {
  const { id = '' } = useParams();
  const [page, setPage] = useState(1);
  const lotBills = useQuery({
    queryKey: ['bills', id, page],
    queryFn: ({ signal }) => fetchLotBills(id, page, signal),
    placeholderData: keepPreviousData,
  });

  return (
    <DeskPage
      title={lotBills.data?.lot.name ?? 'Bills'}
      summary="Balance and credit are worked out from this lot’s history"
      action={
        <Link to="/dues" className={styles.link}>
          All lots
        </Link>
      }
    >
      <Loaded query={lotBills}>
        {(bills) => (
          <Sheets>
            <div className={styles.form}>
              <LotStatement bills={bills} />
              <BillList bills={bills} page={page} onPage={setPage} />
              <PaymentList lotId={bills.lot.id} detailsAt="/payments" />
              <RefundList lotId={bills.lot.id} canReverse />
            </div>
            <div className={styles.form}>
              {bills.credit === 0 ? null : <RefundForm bills={bills} />}
              <RecordForm lot={bills.lot} />
              <ChargeForm lot={bills.lot} />
              <CustomAmount lot={bills.lot} currency={bills.currency} />
            </div>
          </Sheets>
        )}
      </Loaded>
    </DeskPage>
  );
}

interface CustomAmountProps {
  readonly lot: { readonly id: number; readonly name: string };
  readonly currency: string;
}

function CustomAmount({ lot, currency }: CustomAmountProps) {
  const queryClient = useQueryClient();
  const queryKey = ['custom-amounts', lot.id];
  const amounts = useQuery({
    queryKey,
    queryFn: ({ signal }) => fetchCustomAmounts(lot.id, signal),
  });
  const onSuccess = async (): Promise<void> => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey }),
      queryClient.invalidateQueries({ queryKey: ['audit-trail'] }),
    ]);
  };
  const [months] = useState(() => nextMonths(new Date(), MONTHS_AHEAD));
  const save = useMutation({ mutationFn: setCustomAmount, onSuccess });
  const remove = useMutation({ mutationFn: removeCustomAmount, onSuccess });
  const busy = save.isPending || remove.isPending;
  const warning = generalError(save.error, FIELDS) ?? generalError(remove.error, []);

  return (
    <Sheet title="Custom monthly amount">
      <Loaded query={amounts}>
        {(custom) =>
          custom.length === 0 ? (
            <p className={styles.intro}>{lot.name} pays the same as the other lots.</p>
          ) : (
            <>
              <Rows label="Custom amounts">
                {custom.map(({ monthlyAmount, startsOn }) => (
                  <Row
                    key={startsOn}
                    title={`From ${formatMonth(startsOn)}`}
                    amount={formatAmount(monthlyAmount, currency)}
                  />
                ))}
              </Rows>
              <Button
                kind="secondary"
                busy={busy}
                onPress={() => {
                  save.reset();
                  remove.mutate(lot.id);
                }}
              >
                Remove custom amount
              </Button>
            </>
          )
        }
      </Loaded>
      <form
        className={styles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const typed = new FormData(form);
          remove.reset();
          save.mutate(
            {
              lotId: lot.id,
              monthlyAmount: textOf(typed, 'monthlyAmount'),
              startsOn: textOf(typed, 'startsOn'),
            },
            {
              onSuccess: () => {
                form.reset();
              },
            },
          );
        }}
      >
        <TextField
          label="Amount each month"
          name="monthlyAmount"
          type="amount"
          autoComplete="off"
          placeholder="e.g. 1800.00"
          error={fieldError(save.error, 'monthlyAmount')}
        />
        <ChoiceField
          label="Starting"
          name="startsOn"
          choices={months.map((month) => ({
            value: month.slice(0, 7),
            label: formatMonth(month),
          }))}
          error={fieldError(save.error, 'startsOn')}
        />
        {warning === null ? null : <Warning>{warning}</Warning>}
        {save.isSuccess ? <Confirmation>Saved for {lot.name}.</Confirmation> : null}
        {remove.isSuccess ? (
          <Confirmation>
            {lot.name} pays the same as the other lots from its next bill.
          </Confirmation>
        ) : null}
        <Button busy={busy}>Save</Button>
      </form>
    </Sheet>
  );
}
