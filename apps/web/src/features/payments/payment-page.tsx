import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useParams } from 'react-router';
import { AskFirst } from '../../components/ask-first.tsx';
import { Button, ButtonLink } from '../../components/button.tsx';
import { Sheet } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Leaders, Stamp } from '../../components/rows.tsx';
import { ActionArea, Columns, Screen } from '../../components/screen.tsx';
import { Note, Warning } from '../../components/slip.tsx';
import { formatDay } from '../../lib/dates.ts';
import { generalError } from '../../lib/form.ts';
import { formatAmount } from '../../lib/money.ts';
import { methodName, stampOf } from './payment-words.ts';
import styles from './payments.module.css';
import { ReceiptButton } from './receipt-button.tsx';
import { cancelPayment, fetchOwnReceiptUrl, fetchPayment, type Payment } from './payments-api.ts';

const TITLES = {
  pending: 'Sent for review',
  approved: 'Payment approved',
  rejected: 'Payment rejected',
  cancelled: 'Payment cancelled',
} as const;

/** One payment of a member's lot, right after it was sent and later on. */
export function PaymentPage() {
  const { id = '' } = useParams();
  const payment = useQuery({
    queryKey: ['payments', id],
    queryFn: ({ signal }) => fetchPayment(id, signal),
  });
  return (
    <Screen title={titleOf(payment.data)} backTo="/bills/payments">
      <Loaded query={payment}>
        {(loaded) => (
          <Columns
            first={
              <>
                {loaded.status === 'pending' ? (
                  <p className={styles.intro}>
                    Your HOA Admin will check it against the HOA’s own records. We’ll email you when
                    that’s done.
                  </p>
                ) : null}
                <Details payment={loaded} />
              </>
            }
          >
            {loaded.status === 'pending' ? <Changes payment={loaded} /> : null}
          </Columns>
        )}
      </Loaded>
      <ActionArea>
        <ButtonLink to="/bills" kind="secondary">
          Back to bills
        </ButtonLink>
      </ActionArea>
    </Screen>
  );
}

function titleOf(payment: Payment | undefined): string {
  if (payment === undefined) {
    return 'Payment';
  }
  return payment.reversalReason === null ? TITLES[payment.status] : 'Payment reversed';
}

function Details({ payment }: { readonly payment: Payment }) {
  const { amountClaimed, amountReceived, currency } = payment;
  const reason = payment.reversalReason ?? payment.rejectionReason;
  const { kind, word } = stampOf(payment);
  return (
    <Sheet title="Payment">
      <Leaders
        items={[
          { label: 'Amount', value: formatAmount(amountClaimed, currency) },
          ...(amountReceived === null
            ? []
            : [{ label: 'Received', value: formatAmount(amountReceived, currency) }]),
          { label: 'Date paid', value: formatDay(payment.paidOn) },
          { label: 'Method', value: methodName(payment.method) },
          { label: 'Reference', value: payment.referenceNumber ?? 'None' },
          {
            label: 'Extra money',
            value: payment.extraMoney === 'refund' ? 'Refund me' : 'Keep as credit',
          },
          { label: 'Status', value: <Stamp kind={kind}>{word}</Stamp> },
        ]}
      />
      {payment.hasReceipt ? (
        <ReceiptButton load={() => fetchOwnReceiptUrl(payment.id)}>Download receipt</ReceiptButton>
      ) : null}
      {reason === null ? null : <Warning>{`Your HOA Admin said: ${reason}`}</Warning>}
    </Sheet>
  );
}

function Changes({ payment }: { readonly payment: Payment }) {
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState(false);
  const cancel = useMutation({
    mutationFn: () => cancelPayment(payment.id),
    onSettled: async () => {
      setAsking(false);
      await queryClient.invalidateQueries({ queryKey: ['payments'] });
    },
  });
  const warning = generalError(cancel.error, []);

  return (
    <>
      <Note>You can edit or cancel this payment until an HOA Admin reviews it.</Note>
      {warning === null ? null : <Warning>{warning}</Warning>}
      {asking ? (
        <AskFirst
          question="Cancel this payment? Your HOA Admin won’t review it."
          yes="Yes, cancel it"
          no="Keep it"
          busy={cancel.isPending}
          onYes={() => {
            cancel.mutate();
          }}
          onNo={() => {
            setAsking(false);
          }}
        />
      ) : (
        <div className={styles.pair}>
          <ButtonLink to={`/bills/payments/${String(payment.id)}/edit`} kind="secondary">
            Edit
          </ButtonLink>
          <Button
            kind="destructive"
            onPress={() => {
              setAsking(true);
            }}
          >
            Cancel payment
          </Button>
        </div>
      )}
    </>
  );
}
