import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { Button } from '../../components/button.tsx';
import { DeskPage, Sheet, Sheets } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Leaders, Stamp } from '../../components/rows.tsx';
import { Warning } from '../../components/slip.tsx';
import { TextArea } from '../../components/text-area.tsx';
import { TextField } from '../../components/text-field.tsx';
import { formatDay } from '../../lib/dates.ts';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { formatAmount } from '../../lib/money.ts';
import { methodName, STATUS } from './payment-words.ts';
import styles from './payments.module.css';
import {
  approvePayment,
  fetchReceiptUrl,
  fetchReview,
  type PaymentReview,
  rejectPayment,
} from './payments-api.ts';

/** One payment, for an HOA Admin to check and decide on. */
export function ReviewPage() {
  const { id = '' } = useParams();
  const review = useQuery({
    queryKey: ['payments', 'review', id],
    queryFn: ({ signal }) => fetchReview(id, signal),
  });

  return (
    <DeskPage
      title={review.data === undefined ? 'Payment' : `Payment from ${review.data.lot.name}`}
      summary="Check it against your own GCash or bank records before you approve."
      action={
        <Link to="/payments" className={styles.link}>
          All payments to review
        </Link>
      }
    >
      <Loaded query={review}>
        {(payment) => (
          <>
            {payment.possiblyReused.map((earlier) => (
              <Warning key={earlier.paymentId}>
                {earlier.identical ? 'This is the same receipt as' : 'This receipt looks like'} one
                used for a payment of {formatDay(earlier.paidOn)} from {earlier.lot.name}. Compare
                them before you approve.{' '}
                <Link to={`/payments/${String(earlier.paymentId)}`}>See that payment</Link>
              </Warning>
            ))}
            <Sheets>
              {payment.receiptType === null ? null : (
                // A new payment on the same page must not show the last one's receipt.
                <Receipt key={payment.id} id={payment.id} type={payment.receiptType} />
              )}
              <Details payment={payment} />
              {payment.status === 'pending' ? (
                <Decide key={`${String(payment.id)}-decide`} payment={payment} />
              ) : null}
            </Sheets>
          </>
        )}
      </Loaded>
    </DeskPage>
  );
}

function Receipt({ id, type }: { readonly id: number; readonly type: 'photo' | 'pdf' }) {
  const photo = useQuery({
    queryKey: ['receipt', id],
    queryFn: () => fetchReceiptUrl(id),
    enabled: type === 'photo',
    // The link stops working after a minute, so it is never used again later.
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const download = useMutation({
    mutationFn: () => fetchReceiptUrl(id),
    onSuccess: (url) => {
      globalThis.location.assign(url);
    },
  });
  const warning = generalError(download.error, []);

  return (
    <Sheet title="Receipt">
      {type === 'photo' ? (
        <Loaded query={photo}>
          {(url) => <img src={url} alt="Receipt from the member" className={styles.receipt} />}
        </Loaded>
      ) : null}
      {warning === null ? null : <Warning>{warning}</Warning>}
      <Button
        kind="secondary"
        busy={download.isPending}
        onPress={() => {
          download.mutate();
        }}
      >
        {type === 'photo' ? 'Download photo' : 'Download PDF'}
      </Button>
    </Sheet>
  );
}

function Details({ payment }: { readonly payment: PaymentReview }) {
  const { amountClaimed, amountReceived, balance, currency, status } = payment;
  const { kind, word } = STATUS[status];
  const optional = [
    { label: 'Amount received', value: amountReceived && formatAmount(amountReceived, currency) },
    { label: 'Note', value: payment.note },
    { label: 'Reason', value: payment.rejectionReason },
  ].flatMap(({ label, value }) => (typeof value === 'string' ? [{ label, value }] : []));
  return (
    <Sheet title="What the member sent">
      <Leaders
        items={[
          { label: 'Submitted by', value: payment.submittedBy ?? 'Former resident' },
          { label: 'Amount typed', value: formatAmount(amountClaimed, currency) },
          { label: 'Method', value: methodName(payment.method) },
          { label: 'Date paid', value: formatDay(payment.paidOn) },
          { label: 'Reference', value: payment.referenceNumber ?? 'None' },
          {
            label: 'Extra money',
            value: payment.extraMoney === 'refund' ? 'Wants a refund' : 'Keep as credit',
          },
          ...optional,
          { label: 'Lot owes now', value: formatAmount(balance, currency) },
          { label: 'Status', value: <Stamp kind={kind}>{word}</Stamp> },
        ]}
      />
    </Sheet>
  );
}

function Decide({ payment }: { readonly payment: PaymentReview }) {
  const queryClient = useQueryClient();
  const [rejecting, setRejecting] = useState(false);
  // What the admin is looking at. If a newer one loads, the backend asks them to look again.
  const [version] = useState(payment.version);
  const refresh = () =>
    Promise.all(
      ['payments', 'bills', 'lot-balances', 'audit-trail'].map((key) =>
        queryClient.invalidateQueries({ queryKey: [key] }),
      ),
    );
  const approve = useMutation({ mutationFn: approvePayment, onSuccess: refresh });
  const reject = useMutation({ mutationFn: rejectPayment, onSuccess: refresh });
  const needsReference = payment.referenceNumber === null;

  if (rejecting) {
    const warning = generalError(reject.error, ['reason']);
    return (
      <Sheet title="Reject this payment">
        <form
          className={styles.form}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            const reason = textOf(new FormData(event.currentTarget), 'reason');
            reject.mutate({ id: payment.id, version, reason });
          }}
        >
          <TextArea
            label="Reason"
            name="reason"
            hint="The members of the lot see this. For example: No matching GCash transfer found."
            error={fieldError(reject.error, 'reason')}
          />
          {warning === null ? null : <Warning>{warning}</Warning>}
          <div className={styles.pair}>
            <Button kind="destructive" busy={reject.isPending}>
              Reject payment
            </Button>
            <Button
              kind="secondary"
              onPress={() => {
                setRejecting(false);
              }}
            >
              Go back
            </Button>
          </div>
        </form>
      </Sheet>
    );
  }

  const warning = generalError(approve.error, ['amountReceived', 'referenceNumber', 'note']);
  return (
    <Sheet title="Your decision">
      <form
        className={styles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const typed = new FormData(event.currentTarget);
          approve.mutate({
            id: payment.id,
            version,
            amountReceived: textOf(typed, 'amountReceived'),
            referenceNumber: textOf(typed, 'referenceNumber'),
            note: textOf(typed, 'note'),
          });
        }}
      >
        <TextField
          label="Amount received"
          name="amountReceived"
          type="amount"
          autoComplete="off"
          defaultValue={(payment.amountClaimed / 100).toFixed(2)}
          hint="Type what your own records show. It goes to the oldest unpaid bill first."
          error={fieldError(approve.error, 'amountReceived')}
        />
        {needsReference ? (
          <TextField
            label="Reference number"
            name="referenceNumber"
            type="text"
            autoComplete="off"
            placeholder="Type it from the receipt"
            hint="Needed before you approve. For cash, type CASH and add a note."
            error={fieldError(approve.error, 'referenceNumber')}
          />
        ) : null}
        <TextArea label="Note" name="note" error={fieldError(approve.error, 'note')} />
        {payment.receiptType === null ? null : (
          <p className={styles.helper}>The receipt is deleted once you approve.</p>
        )}
        {warning === null ? null : <Warning>{warning}</Warning>}
        <div className={styles.pair}>
          <Button busy={approve.isPending}>Approve</Button>
          <Button
            kind="destructive"
            onPress={() => {
              setRejecting(true);
            }}
          >
            Reject
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
