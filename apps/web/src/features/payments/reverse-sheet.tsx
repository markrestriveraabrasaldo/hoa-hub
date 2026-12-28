import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../../components/button.tsx';
import { Sheet } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { RadioField } from '../../components/radio-field.tsx';
import { Warning } from '../../components/slip.tsx';
import { TextField } from '../../components/text-field.tsx';
import { useSettled } from '../../hooks/use-settled.ts';
import { generalError } from '../../lib/form.ts';
import styles from './payments.module.css';
import {
  fetchLotBalances,
  type PaymentReview,
  recordPayment,
  reversePayment,
} from './payments-api.ts';
import { ReasonForm } from '../../components/reason-form.tsx';
import { useMoneyRefresh } from './use-money-refresh.ts';

/** Undoes an approved payment, with a reason. Both stay in the history. */
export function ReverseSheet({ payment }: { readonly payment: PaymentReview }) {
  const [asking, setAsking] = useState(false);
  const reverse = useMutation({ mutationFn: reversePayment, onSuccess: useMoneyRefresh() });

  return (
    <Sheet title="Reverse this payment">
      {asking ? (
        <ReasonForm
          sendWord="Reverse payment"
          hint="The members of the lot see this. For example: Bank transfer was returned."
          busy={reverse.isPending}
          error={reverse.error}
          onSend={(reason) => {
            reverse.mutate({ id: payment.id, reason });
          }}
          onBack={() => {
            setAsking(false);
          }}
        />
      ) : (
        <>
          <p className={styles.intro}>
            An approved payment can’t be edited or deleted. Reverse it if the money was returned or
            it belongs to another lot. What it paid is owed again.
          </p>
          <Button
            kind="destructive"
            onPress={() => {
              setAsking(true);
            }}
          >
            Reverse
          </Button>
        </>
      )}
    </Sheet>
  );
}

/** Records a reversed payment again for the lot it belongs to. */
export function MoveSheet({ payment }: { readonly payment: PaymentReview }) {
  const navigate = useNavigate();
  const refresh = useMoneyRefresh();
  const [typed, setTyped] = useState('');
  const [lotId, setLotId] = useState<string>();
  const [submissionKey] = useState(() => crypto.randomUUID());
  const search = useSettled(typed.trim());
  const lots = useQuery({
    queryKey: ['lot-balances', search, 1],
    queryFn: ({ signal }) => fetchLotBalances(search, 1, signal),
    placeholderData: keepPreviousData,
  });
  const move = useMutation({
    mutationFn: recordPayment,
    onSuccess: async ({ id }) => {
      await refresh();
      await navigate(`/payments/${String(id)}`);
    },
  });
  const warning = generalError(move.error, []);

  return (
    <Sheet title="Was it for another lot?">
      <form
        className={styles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (lotId !== undefined) {
            move.mutate({
              lotId: Number(lotId),
              amount: ((payment.amountReceived ?? payment.amountClaimed) / 100).toFixed(2),
              paidOn: payment.paidOn,
              method: payment.method,
              referenceNumber: '',
              note: '',
              replacesPaymentId: payment.id,
              submissionKey,
            });
          }
        }}
      >
        <p className={styles.intro}>
          Record the same payment for the right lot. It keeps its amount, date and reference number.
        </p>
        <TextField
          label="Search lots"
          name="search"
          type="search"
          autoComplete="off"
          onType={(text) => {
            setTyped(text);
            // The picked lot may no longer be in view.
            setLotId(undefined);
          }}
        />
        <Loaded query={lots}>
          {({ items }) => (
            <RadioField
              legend="Lot"
              name="lot"
              look="list"
              picked={lotId}
              onPick={setLotId}
              choices={items
                .filter(({ id }) => id !== payment.lot.id)
                .slice(0, 8)
                .map(({ id, name }) => ({ value: String(id), label: name }))}
            />
          )}
        </Loaded>
        {warning === null ? null : <Warning>{warning}</Warning>}
        <Button busy={move.isPending || lotId === undefined}>Record for this lot</Button>
      </form>
    </Sheet>
  );
}
