import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Button } from '../../components/button.tsx';
import { useSayDone } from '../../components/done-slip.tsx';
import { ChoiceField } from '../../components/choice-field.tsx';
import { Sheet } from '../../components/desk.tsx';
import { Note, Warning } from '../../components/slip.tsx';
import { TextField } from '../../components/text-field.tsx';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { formatAmount } from '../../lib/money.ts';
import { METHODS } from './payment-words.ts';
import styles from './payments.module.css';
import { type LotBills, recordRefund } from './payments-api.ts';
import { useMoneyRefresh } from './use-money-refresh.ts';

const FIELDS = ['amount', 'method', 'referenceNumber'];

/** Records credit an admin already sent back outside the app. Show it only for a lot with credit. */
export function RefundForm({ bills }: { readonly bills: LotBills }) {
  const { lot, credit, currency, refundRequested } = bills;
  const form = useRef<HTMLFormElement>(null);
  // A new one after each refund, so a second tap or a retry records nothing twice.
  const [submissionKey, setSubmissionKey] = useState(() => crypto.randomUUID());
  const refresh = useMoneyRefresh();
  const sayDone = useSayDone();
  const record = useMutation({
    mutationFn: recordRefund,
    onSuccess: async () => {
      sayDone(`The refund to ${lot.name} is recorded.`);
      form.current?.reset();
      setSubmissionKey(crypto.randomUUID());
      await refresh();
    },
  });
  const warning = generalError(record.error, FIELDS);

  return (
    <Sheet title="Record a refund">
      {refundRequested ? <Note>A member of this lot asked for the credit back.</Note> : null}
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
            method: textOf(typed, 'method'),
            referenceNumber: textOf(typed, 'referenceNumber'),
            submissionKey,
          });
        }}
      >
        <TextField
          label="Amount sent back"
          name="amount"
          type="amount"
          autoComplete="off"
          hint={`Send it first, outside the app. At most ${formatAmount(credit, currency)}.`}
          error={fieldError(record.error, 'amount')}
        />
        <ChoiceField
          label="Method"
          name="method"
          choices={METHODS}
          error={fieldError(record.error, 'method')}
        />
        <TextField
          label="Reference number"
          name="referenceNumber"
          type="text"
          autoComplete="off"
          error={fieldError(record.error, 'referenceNumber')}
        />
        {warning === null ? null : <Warning>{warning}</Warning>}
        <Button busy={record.isPending}>Record refund</Button>
      </form>
    </Sheet>
  );
}
