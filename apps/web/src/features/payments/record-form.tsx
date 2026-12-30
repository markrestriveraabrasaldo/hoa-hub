import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Button } from '../../components/button.tsx';
import { ChoiceField } from '../../components/choice-field.tsx';
import { Sheet } from '../../components/desk.tsx';
import { Confirmation, Warning } from '../../components/slip.tsx';
import { TextArea } from '../../components/text-area.tsx';
import { DateField } from '../../components/date-field.tsx';
import { TextField } from '../../components/text-field.tsx';
import { localToday } from '../../lib/calendar.ts';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { METHODS } from './payment-words.ts';
import styles from './payments.module.css';
import { recordPayment } from './payments-api.ts';
import { useMoneyRefresh } from './use-money-refresh.ts';

const FIELDS = ['amount', 'paidOn', 'method', 'referenceNumber', 'note'];

/** Money the HOA already has, such as cash at the office. It is approved at once. */
export function RecordForm({
  lot,
}: {
  readonly lot: { readonly id: number; readonly name: string };
}) {
  const form = useRef<HTMLFormElement>(null);
  // One for each payment, so a second tap or a retry records nothing twice.
  const [submissionKey, setSubmissionKey] = useState(() => crypto.randomUUID());
  const refresh = useMoneyRefresh();
  const record = useMutation({
    mutationFn: recordPayment,
    onSuccess: async () => {
      form.current?.reset();
      setSubmissionKey(crypto.randomUUID());
      await refresh();
    },
  });
  const warning = generalError(record.error, FIELDS);

  return (
    <Sheet title="Record a payment">
      <form
        ref={form}
        className={styles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const typed = new FormData(event.currentTarget);
          record.mutate({
            lotId: lot.id,
            amount: textOf(typed, 'amount'),
            paidOn: textOf(typed, 'paidOn'),
            method: textOf(typed, 'method'),
            referenceNumber: textOf(typed, 'referenceNumber'),
            note: textOf(typed, 'note'),
            submissionKey,
          });
        }}
      >
        <TextField
          label="Amount received"
          name="amount"
          type="amount"
          autoComplete="off"
          placeholder="e.g. 1500.00"
          error={fieldError(record.error, 'amount')}
        />
        <DateField
          label="Date paid"
          name="paidOn"
          last={localToday()}
          error={fieldError(record.error, 'paidOn')}
        />
        <ChoiceField
          label="Method"
          name="method"
          choices={METHODS}
          initial="cash"
          error={fieldError(record.error, 'method')}
        />
        <TextField
          label="Reference number"
          name="referenceNumber"
          type="text"
          autoComplete="off"
          hint="For cash, type CASH and add a note."
          error={fieldError(record.error, 'referenceNumber')}
        />
        <TextArea
          label="Note"
          name="note"
          hint="For example: Paid at the office."
          error={fieldError(record.error, 'note')}
        />
        {warning === null ? null : <Warning>{warning}</Warning>}
        {record.isSuccess ? <Confirmation>Recorded for {lot.name}.</Confirmation> : null}
        <Button busy={record.isPending}>Record as approved</Button>
      </form>
    </Sheet>
  );
}
