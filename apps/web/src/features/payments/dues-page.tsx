import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../../components/button.tsx';
import { DeskPage, Sheet, Sheets } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { RadioField } from '../../components/radio-field.tsx';
import { Pager, Row, Rows } from '../../components/rows.tsx';
import { Confirmation, Warning } from '../../components/slip.tsx';
import { TextArea } from '../../components/text-area.tsx';
import { TextField } from '../../components/text-field.tsx';
import { useSettled } from '../../hooks/use-settled.ts';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { formatAmount } from '../../lib/money.ts';
import { PAGE_SIZE } from '../../lib/paging.ts';
import { ChargeForm } from './charge-form.tsx';
import styles from './payments.module.css';
import {
  changeDuesSettings,
  type DuesSettings,
  type DuesSettingsChange,
  fetchDuesSettings,
  fetchLotBalances,
} from './payments-api.ts';

const SETTINGS_KEY = ['dues-settings'];
const FIELDS = ['monthlyAmount', 'currency', 'paymentDetails'];

/** What an HOA charges, and what each lot owes. */
export function DuesPage() {
  const settings = useQuery({
    queryKey: SETTINGS_KEY,
    queryFn: ({ signal }) => fetchDuesSettings(signal),
  });

  return (
    <DeskPage title="Dues" summary="What each lot pays, and what it still owes">
      <Sheets>
        <Balances />
        <Sheet title="Monthly dues">
          <Loaded query={settings}>{(loaded) => <SettingsForm loaded={loaded} />}</Loaded>
        </Sheet>
        <ChargeForm lot={null} />
      </Sheets>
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
                  {...(credit === 0 ? {} : { line: `${formatAmount(credit, currency)} credit` })}
                  end={
                    <Link
                      to={`/dues/lots/${String(id)}`}
                      aria-label={`Bills of ${name}`}
                      className={styles.link}
                    >
                      Bills
                    </Link>
                  }
                />
              ))}
            </Rows>
            <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
          </>
        )}
      </Loaded>
    </Sheet>
  );
}

function SettingsForm({ loaded }: { readonly loaded: DuesSettings }) {
  const queryClient = useQueryClient();
  // What the form started from. Only what differs from it is sent, so a form
  // left open does not undo what another admin changed in the meantime.
  const [before, setBefore] = useState(loaded);
  const save = useMutation({
    mutationFn: changeDuesSettings,
    onSuccess: async (saved) => {
      setBefore(saved);
      queryClient.setQueryData(SETTINGS_KEY, saved);
      await queryClient.invalidateQueries({ queryKey: ['audit-trail'] });
    },
  });
  const warning = generalError(save.error, FIELDS);

  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate(changeIn(new FormData(event.currentTarget), before));
      }}
    >
      <TextField
        label="Amount for each lot"
        name="monthlyAmount"
        type="amount"
        autoComplete="off"
        placeholder="e.g. 1500.00"
        defaultValue={typedAmount(before)}
        hint="Applies from the next bill, made on the 1st. Bills already created don’t change."
        error={fieldError(save.error, 'monthlyAmount')}
      />
      <TextField
        label="Currency"
        name="currency"
        type="text"
        autoComplete="off"
        defaultValue={before.currency}
        error={fieldError(save.error, 'currency')}
      />
      <RadioField
        legend="Partial payments"
        name="partialPaymentsAllowed"
        look="tabs"
        choices={[
          { value: 'yes', label: 'Allowed' },
          { value: 'no', label: 'Not allowed' },
        ]}
        initial={before.partialPaymentsAllowed ? 'yes' : 'no'}
      />
      <TextArea
        label="Where members pay"
        name="paymentDetails"
        defaultValue={before.paymentDetails ?? ''}
        hint="Your GCash number, bank account and office hours."
        error={fieldError(save.error, 'paymentDetails')}
      />
      {warning === null ? null : <Warning>{warning}</Warning>}
      {save.isSuccess ? <Confirmation>Saved.</Confirmation> : null}
      <Button busy={save.isPending}>Save</Button>
    </form>
  );
}

function typedAmount({ monthlyAmount }: DuesSettings): string {
  return monthlyAmount === null ? '' : (monthlyAmount / 100).toFixed(2);
}

function changeIn(form: FormData, before: DuesSettings): DuesSettingsChange {
  const monthlyAmount = textOf(form, 'monthlyAmount').trim();
  const currency = textOf(form, 'currency').trim();
  const paymentDetails = textOf(form, 'paymentDetails').replaceAll('\r\n', '\n').trim();
  const partialPaymentsAllowed = textOf(form, 'partialPaymentsAllowed') === 'yes';
  return {
    ...(monthlyAmount === typedAmount(before) ? {} : { monthlyAmount }),
    ...(currency === before.currency ? {} : { currency }),
    ...(paymentDetails === (before.paymentDetails ?? '') ? {} : { paymentDetails }),
    ...(partialPaymentsAllowed === before.partialPaymentsAllowed ? {} : { partialPaymentsAllowed }),
  };
}
