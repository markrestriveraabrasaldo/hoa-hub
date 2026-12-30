import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../components/button.tsx';
import { useSayDone } from '../../components/done-slip.tsx';
import { RadioField } from '../../components/radio-field.tsx';
import { Leaders } from '../../components/rows.tsx';
import { Warning } from '../../components/slip.tsx';
import { TextArea } from '../../components/text-area.tsx';
import { TextField } from '../../components/text-field.tsx';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { formatAmount } from '../../lib/money.ts';
import ticket from './dues.module.css';
import styles from './payments.module.css';
import {
  changeDuesSettings,
  type DuesSettings,
  type DuesSettingsChange,
  SETTINGS_KEY,
} from './payments-api.ts';

const FIELDS = ['monthlyAmount', 'currency', 'paymentDetails'];

/** What every lot pays each month, to read. The form comes after pressing Change. */
export function MonthlyDues({ settings }: { readonly settings: DuesSettings }) {
  const [isChanging, setIsChanging] = useState(false);
  const { monthlyAmount, currency, partialPaymentsAllowed, paymentDetails } = settings;
  if (isChanging) {
    return (
      <div className={`${ticket.narrow} ${ticket.sheet}`}>
        <SettingsForm
          loaded={settings}
          onDone={() => {
            setIsChanging(false);
          }}
        />
      </div>
    );
  }
  return (
    <section aria-label="Monthly dues" className={`${ticket.narrow} ${ticket.ticket}`}>
      <div className={ticket.top}>
        <p className={ticket.label}>Each lot pays</p>
        <p className={ticket.amount}>
          {monthlyAmount === null ? 'Not set yet' : formatAmount(monthlyAmount, currency)}
        </p>
        <p className={ticket.line}>
          {monthlyAmount === null
            ? 'No monthly bills are made until you set an amount.'
            : 'a month, billed on the 1st. A lot with its own amount pays that instead.'}
        </p>
      </div>
      <div className={ticket.stub}>
        <Leaders
          items={[
            {
              label: 'Partial payments',
              value: partialPaymentsAllowed ? 'Allowed' : 'Not allowed',
            },
            { label: 'Currency', value: currency },
            {
              label: 'Members pay to',
              value: <span className={ticket.typed}>{paymentDetails ?? 'Not set yet'}</span>,
            },
          ]}
        />
        <Button
          kind="secondary"
          label="Change the monthly dues"
          onPress={() => {
            setIsChanging(true);
          }}
        >
          Change
        </Button>
      </div>
    </section>
  );
}

function SettingsForm({
  loaded,
  onDone,
}: {
  readonly loaded: DuesSettings;
  readonly onDone: () => void;
}) {
  const queryClient = useQueryClient();
  // What the form started from. Only what differs from it is sent, so a form
  // left open does not undo what another admin changed in the meantime.
  const [before] = useState(loaded);
  const sayDone = useSayDone();
  const save = useMutation({
    mutationFn: changeDuesSettings,
    onSuccess: async (saved) => {
      queryClient.setQueryData(SETTINGS_KEY, saved);
      sayDone('The monthly dues are saved.');
      onDone();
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
      <div className={ticket.answers}>
        <Button busy={save.isPending}>Save</Button>
        <Button kind="secondary" onPress={onDone}>
          Cancel
        </Button>
      </div>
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
