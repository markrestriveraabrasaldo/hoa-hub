import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useId, useState } from 'react';
import { Button } from '../../components/button.tsx';
import { ChoiceField } from '../../components/choice-field.tsx';
import { LeaveQuestion } from '../../components/leave-question.tsx';
import { PhotoField } from '../../components/photo-field.tsx';
import { RadioField } from '../../components/radio-field.tsx';
import { ActionArea } from '../../components/screen.tsx';
import { Warning } from '../../components/slip.tsx';
import { DateField } from '../../components/date-field.tsx';
import { TextField } from '../../components/text-field.tsx';
import { ApiError } from '../../lib/api-client.ts';
import { localToday } from '../../lib/calendar.ts';
import { fieldError, generalError } from '../../lib/form.ts';
import { formatAmount } from '../../lib/money.ts';
import { METHODS } from './payment-words.ts';
import styles from './payments.module.css';
import type { Payment, PaymentPage } from './payments-api.ts';

const FIELDS = ['amount', 'paidOn', 'method', 'receipt', 'referenceNumber', 'extraMoney'];
const MAX_RECEIPT_BYTES = 10 * 1024 * 1024;
const EXTRA_MONEY = [
  { value: 'credit', label: 'Keep it as credit' },
  { value: 'refund', label: 'Refund me' },
];

interface PaymentFormProps {
  readonly about: PaymentPage;
  /** The payment to change. Left out for a new one. */
  readonly payment?: Payment;
  readonly send: (form: FormData) => Promise<void>;
  readonly sendWord: string;
}

/** What a member paid, and the proof of it. */
export function PaymentForm({ about, payment, send, sendWord }: PaymentFormProps) {
  const queryClient = useQueryClient();
  const [receipt, setReceipt] = useState<File>();
  const sending = useMutation({
    mutationFn: async (form: FormData) => {
      await send(withReceipt(form, receipt));
    },
    // Also after a refusal, which can mean that what is on the screen is old.
    onSettled: () =>
      Promise.all(
        ['payments', 'payment-page'].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      ),
  });
  const { error } = sending;
  const warning = generalError(error, FIELDS);
  const owed = `Owed now: ${formatAmount(about.balance, about.currency)}.`;

  return (
    <form
      className={styles.payment}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        sending.mutate(new FormData(event.currentTarget));
      }}
    >
      <LeaveQuestion what="payment" isChanged={receipt !== undefined} />
      <Part title="2. Tell us what you paid">
        <TextField
          label="Amount paid"
          name="amount"
          type="amount"
          autoComplete="off"
          placeholder="e.g. 1500.00"
          {...(payment === undefined
            ? {}
            : { defaultValue: (payment.amountClaimed / 100).toFixed(2) })}
          hint={
            about.partialPaymentsAllowed || about.balance === 0
              ? owed
              : `${owed} Your HOA asks for the full amount.`
          }
          error={fieldError(error, 'amount')}
        />
        <div className={styles.pair}>
          <DateField
            label="Date paid"
            name="paidOn"
            last={localToday()}
            {...(payment === undefined ? {} : { defaultValue: payment.paidOn })}
            error={fieldError(error, 'paidOn')}
          />
          <ChoiceField
            label="Method"
            name="method"
            choices={METHODS}
            {...(payment === undefined ? {} : { initial: payment.method })}
            error={fieldError(error, 'method')}
          />
        </div>
      </Part>
      <Part title="3. Proof: one is enough">
        <PhotoField
          label={payment?.hasReceipt === true ? 'Replace receipt photo' : 'Add receipt photo'}
          accept="image/jpeg,image/png,application/pdf"
          makesSmaller
          hint="JPG, PNG or PDF. A large photo is made smaller for you."
          picked={receipt}
          onPick={setReceipt}
          error={fieldError(error, 'receipt')}
        />
        <p className={styles.or}>or</p>
        <TextField
          label="Reference number"
          name="referenceNumber"
          type="text"
          autoComplete="off"
          placeholder="e.g. 1029 3847 5561"
          defaultValue={payment?.referenceNumber ?? ''}
          error={fieldError(error, 'referenceNumber')}
        />
      </Part>
      <RadioField
        legend="If you paid more than you owe"
        name="extraMoney"
        look="list"
        choices={EXTRA_MONEY}
        initial={payment?.extraMoney ?? 'credit'}
        error={fieldError(error, 'extraMoney')}
      />
      <ActionArea>
        {warning === null ? null : <Warning>{warning}</Warning>}
        <Button busy={sending.isPending}>{sendWord}</Button>
      </ActionArea>
    </form>
  );
}

function Part({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={styles.part}>
      <h2 id={id} className={styles.partTitle}>
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Adds the picked file. One that is too large is stopped here, and not after uploading all of it. */
function withReceipt(form: FormData, receipt: File | undefined): FormData {
  if (receipt !== undefined && receipt.size > MAX_RECEIPT_BYTES) {
    const message = 'Use a file of at most 10 MB.';
    throw new ApiError('invalid_input', message, [{ field: 'receipt', message }]);
  }
  if (receipt !== undefined) {
    form.set('receipt', receipt);
  }
  return form;
}
