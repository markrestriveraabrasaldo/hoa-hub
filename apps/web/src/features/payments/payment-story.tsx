import { Sheet } from '../../components/desk.tsx';
import { type Stop, Trail } from '../../components/trail.tsx';
import { shortDay, shortTime } from '../../lib/dates.ts';
import { formatAmount } from '../../lib/money.ts';
import { billName } from './payment-words.ts';
import styles from './payment-story.module.css';
import type { OwnPayment } from './payments-api.ts';

const BY = {
  gcash: 'With GCash',
  bank_transfer: 'By bank transfer',
  cash: 'In cash',
  other: undefined,
} as const;

/** What happened to a payment, step by step, with what comes next while it waits. */
export function PaymentStory({ payment }: { readonly payment: OwnPayment }) {
  return (
    <Sheet title="What happened">
      <Trail label="What happened" stops={stopsOf(payment)} isTall />
    </Sheet>
  );
}

function stopsOf(payment: OwnPayment): Stop[] {
  const { recordedByAdmin, submittedAt, method, status, timeZone } = payment;
  const moment = (time: string | null) => (time === null ? {} : { at: momentOf(time, timeZone) });
  const sent: Stop = {
    key: 'sent',
    title: recordedByAdmin ? 'Recorded by your HOA Admin' : 'Sent',
    about: BY[method],
    look: 'filled',
    ...moment(submittedAt),
  };
  const approved: Stop = {
    key: 'approved',
    title: 'Approved',
    about: receivedText(payment),
    look: 'filled',
    ...moment(payment.reviewedAt),
  };

  if (payment.reversalReason !== null) {
    return [
      sent,
      ...(recordedByAdmin ? [] : [approved]),
      {
        key: 'reversed',
        title: 'Reversed',
        about: `Your HOA Admin said: ${payment.reversalReason}`,
        look: 'bad',
        ...moment(payment.reversedAt),
      },
      unused('Its money does not count any more. Bills it paid are open again.'),
    ];
  }
  if (status === 'pending') {
    return [
      sent,
      {
        key: 'checked',
        title: 'Being checked',
        about:
          'Your HOA Admin compares it with the HOA’s own records. We’ll email you when that’s done.',
        look: 'ahead',
      },
      { key: 'used', title: 'Used for your bills', look: 'ahead' },
    ];
  }
  if (status === 'approved') {
    return [sent, ...(recordedByAdmin ? [] : [approved]), usedStop(payment)];
  }
  if (status === 'rejected') {
    return [
      sent,
      {
        key: 'rejected',
        title: 'Rejected',
        about: `Your HOA Admin said: ${payment.rejectionReason ?? ''}`,
        look: 'bad',
        ...moment(payment.reviewedAt),
      },
      unused('Your balance did not change.'),
    ];
  }
  return [
    sent,
    {
      key: 'cancelled',
      title: 'Cancelled',
      about: 'Your HOA Admin won’t review it.',
      look: 'filled',
      ...moment(payment.cancelledAt),
    },
    unused('Your balance did not change.'),
  ];
}

function unused(about: string): Stop {
  return { key: 'used', title: 'Not used for your bills', about, look: 'ahead' };
}

/** On two lines, so that the words beside it have room on a phone. */
function momentOf(time: string, timeZone: string): NonNullable<Stop['at']> {
  const moment = new Date(time);
  return {
    time,
    text: (
      <>
        {shortDay(moment, timeZone)}, <br />
        {shortTime(moment, timeZone)}
      </>
    ),
  };
}

function receivedText({ amountClaimed, amountReceived, currency }: OwnPayment): string {
  const claimed = formatAmount(amountClaimed, currency);
  return amountReceived === null || amountReceived === amountClaimed
    ? `All ${claimed} was received`
    : `${formatAmount(amountReceived, currency)} was received, not ${claimed}`;
}

function usedStop(payment: OwnPayment): Stop {
  const { usedFor, amountReceived, currency, timeZone } = payment;
  if (usedFor.length === 0) {
    return {
      key: 'used',
      title: 'Not used for a bill yet',
      about: 'You had nothing to pay with it so far.',
      look: 'ahead',
    };
  }
  const extra = (amountReceived ?? 0) - usedFor.reduce((sum, { amount }) => sum + amount, 0);
  return {
    key: 'used',
    title: 'Used for your bills',
    look: 'filled',
    children: (
      <ul aria-label="Bills it paid" className={styles.used}>
        {usedFor.map((bill) => (
          <Used
            // A bill gets money from one payment twice when another payment was reversed.
            key={`${String(bill.billId)} ${bill.usedAt}`}
            name={billName(bill)}
            amount={formatAmount(bill.amount, currency)}
            line={`${bill.isPaid ? 'Paid in full' : 'Paid in part'} · ${shortDay(new Date(bill.usedAt), timeZone)}`}
          />
        ))}
        {extra > 0 ? (
          <Used name="Extra" amount={formatAmount(extra, currency)} line="Not used for a bill" />
        ) : null}
      </ul>
    ),
  };
}

function Used({
  name,
  amount,
  line,
}: {
  readonly name: string;
  readonly amount: string;
  readonly line: string;
}) {
  return (
    <li>
      <span className={styles.name}>{name}</span> <span className={styles.amount}>{amount}</span>{' '}
      <small>{line}</small>
    </li>
  );
}
