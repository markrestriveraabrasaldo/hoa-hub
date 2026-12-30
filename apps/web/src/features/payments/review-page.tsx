import { useMutation, useQuery } from '@tanstack/react-query';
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
import { ReceiptButton } from './receipt-button.tsx';
import { ReasonForm } from '../../components/reason-form.tsx';
import { MoveSheet, ReverseSheet } from './reverse-sheet.tsx';
import { useMoneyRefresh } from './use-money-refresh.ts';
import { methodName, stampOf } from './payment-words.ts';
import styles from './payments.module.css';
import {
  approvePayment,
  fetchReceiptUrl,
  fetchReview,
  type PaymentReview,
  rejectPayment,
} from './payments-api.ts';

const summaryOf = (payment: PaymentReview | undefined): string =>
  payment === undefined || payment.status === 'pending'
    ? 'Check it against your own GCash or bank records before you approve.'
    : 'What was recorded. It can’t be edited.';

function useReview(id: string) {
  return useQuery({
    queryKey: ['payments', 'review', id],
    queryFn: ({ signal }) => fetchReview(id, signal),
  });
}

/** One payment on a page of its own, such as from a notification or after it was decided. */
export function ReviewPage() {
  const { id = '' } = useParams();
  const { data } = useReview(id);
  return (
    <DeskPage
      title={data === undefined ? 'Payment' : `Payment from ${data.lot.name}`}
      summary={summaryOf(data)}
      back={{ to: '/payments', name: 'payments to review' }}
    >
      <Review id={id} />
    </DeskPage>
  );
}

/** The same in the drawer of the list. */
export function ReviewInDrawer({ id }: { readonly id: number }) {
  const { data } = useReview(String(id));
  return (
    <>
      <h2 className={styles.opened}>
        {data === undefined ? 'Payment' : `Payment from ${data.lot.name}`}
      </h2>
      <p className={styles.intro}>{summaryOf(data)}</p>
      <Review id={String(id)} />
    </>
  );
}

/** One payment, for an HOA Admin to check and decide on. */
function Review({ id }: { readonly id: string }) {
  // Its stamp comes down once, right after Approve was pressed.
  const [approvedId, setApprovedId] = useState<number | null>(null);
  const review = useReview(id);
  return (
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
            <Details payment={payment} isJustApproved={payment.id === approvedId} />
            {payment.status === 'pending' ? (
              <Decide
                key={`${String(payment.id)}-decide`}
                payment={payment}
                onApproved={() => {
                  setApprovedId(payment.id);
                }}
              />
            ) : null}
            {payment.status === 'approved' && payment.reversalReason === null ? (
              <ReverseSheet payment={payment} />
            ) : null}
            {payment.reversalReason === null ? null : <MoveSheet payment={payment} />}
          </Sheets>
        </>
      )}
    </Loaded>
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

  return (
    <Sheet title="Receipt">
      {type === 'photo' ? (
        <Loaded query={photo}>
          {(url) => <img src={url} alt="Receipt from the member" className={styles.receipt} />}
        </Loaded>
      ) : null}
      <ReceiptButton load={() => fetchReceiptUrl(id)}>
        {type === 'photo' ? 'Download photo' : 'Download PDF'}
      </ReceiptButton>
    </Sheet>
  );
}

function Details({
  payment,
  isJustApproved,
}: {
  readonly payment: PaymentReview;
  readonly isJustApproved: boolean;
}) {
  const { amountClaimed, amountReceived, balance, currency } = payment;
  const { kind, word } = stampOf(payment);
  const optional = [
    { label: 'Amount received', value: amountReceived && formatAmount(amountReceived, currency) },
    { label: 'Note', value: payment.note },
    { label: 'Reason', value: payment.reversalReason ?? payment.rejectionReason },
  ].flatMap(({ label, value }) => (typeof value === 'string' ? [{ label, value }] : []));
  const isStamped = isJustApproved && word === 'Approved';
  return (
    <div className={isStamped ? styles.hit : undefined}>
      <Sheet title={payment.status === 'pending' ? 'What the member sent' : 'Payment details'}>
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
            ...(isStamped ? [] : [{ label: 'Status', value: <Stamp kind={kind}>{word}</Stamp> }]),
          ]}
        />
        {isStamped ? (
          <p ref={bringIntoView} className={styles.stampRoom}>
            <span className={styles.bigStamp}>{word}</span>
          </p>
        ) : null}
      </Sheet>
    </div>
  );
}

/** On a phone the button was below the sheet that is stamped. */
function bringIntoView(element: HTMLElement | null): void {
  element?.scrollIntoView({ block: 'nearest' });
}

function Decide({
  payment,
  onApproved,
}: {
  readonly payment: PaymentReview;
  readonly onApproved: () => void;
}) {
  const [rejecting, setRejecting] = useState(false);
  // What the admin is looking at. If a newer one loads, the backend asks them to look again.
  const [version] = useState(payment.version);
  const refresh = useMoneyRefresh();
  const approve = useMutation({
    mutationFn: approvePayment,
    onSuccess: () => {
      onApproved();
      return refresh();
    },
  });
  const reject = useMutation({ mutationFn: rejectPayment, onSuccess: refresh });
  const needsReference = payment.referenceNumber === null;

  if (rejecting) {
    return (
      <Sheet title="Reject this payment">
        <ReasonForm
          sendWord="Reject payment"
          hint="The members of the lot see this. For example: No matching GCash transfer found."
          busy={reject.isPending}
          error={reject.error}
          onSend={(reason) => {
            reject.mutate({ id: payment.id, version, reason });
          }}
          onBack={() => {
            setRejecting(false);
          }}
        />
      </Sheet>
    );
  }

  const warning = generalError(approve.error, [
    'amountReceived',
    'note',
    ...(needsReference ? ['referenceNumber'] : []),
  ]);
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
