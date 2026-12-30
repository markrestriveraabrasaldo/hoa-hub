import type { ReactNode } from 'react';
import { Leaf } from '../../components/leaf.tsx';
import { TabIcon } from '../../components/tab-icon.tsx';
import { daysBetween } from '../../lib/calendar.ts';
import { monthName, nearDay } from '../../lib/dates.ts';
import { formatAmount } from '../../lib/money.ts';
import { billName } from './payment-words.ts';
import type { Owed, OwnBills } from './payments-api.ts';
import styles from './to-pay.module.css';

/** The one thing to do next about the bills: what is late, what is due, or that there is nothing to pay. */
export function ToPay({ bills }: { readonly bills: OwnBills }) {
  const { balance, currency } = bills;
  const { today, beingChecked, overdue, next } = bills.toPay;
  const money = (centavos: number) => formatAmount(centavos, currency);
  const then = next === null ? undefined : `Then ${money(next.amount)} by ${nearDay(next.dueOn)}`;

  if (beingChecked !== null) {
    return (
      <Line
        look="waiting"
        start={<Badge name="bill" />}
        title={`${money(beingChecked.amount)} is being checked`}
        lines={[
          `Sent on ${nearDay(beingChecked.sentOn)}. No need to pay it again.`,
          overdue === null ? then : `Another ${money(overdue.amount)} is overdue`,
        ]}
      />
    );
  }
  if (overdue !== null) {
    return (
      <Line
        look="late"
        start={<Leaf day={overdue.dueOn} isLate />}
        title={`${money(overdue.amount)} is overdue`}
        lines={[lateText(overdue, today), then]}
      />
    );
  }
  if (next !== null) {
    return (
      <Line
        look="due"
        start={<Leaf day={next.dueOn} />}
        title={`Pay ${money(next.amount)} by ${nearDay(next.dueOn)}`}
        lines={[`${whatFor(next)}, ${untilText(daysBetween(today, next.dueOn))}`]}
      />
    );
  }
  if (balance > 0) {
    // Not from a bill: credit that was sent back, and then its payment was reversed.
    return (
      <Line
        look="due"
        start={<Badge name="bill" />}
        title={`Pay ${money(balance)}`}
        lines={['It has no due date. Your HOA Admin can tell you what it is for.']}
      />
    );
  }
  return (
    <Line
      look="clear"
      start={<Badge name="tick" />}
      title="Nothing to pay now"
      lines={[nextDuesText(bills)]}
    />
  );
}

function Line({
  look,
  start,
  title,
  lines,
}: {
  readonly look: 'late' | 'due' | 'waiting' | 'clear';
  readonly start: ReactNode;
  readonly title: string;
  readonly lines: readonly (string | undefined)[];
}) {
  return (
    <div className={`${styles.line} ${styles[look]}`}>
      {start}
      <div className={styles.text}>
        <p className={styles.title}>{title}</p>
        {lines.map((line) => (line === undefined ? null : <p key={line}>{line}</p>))}
      </div>
    </div>
  );
}

function Badge({ name }: { readonly name: 'bill' | 'tick' }) {
  return (
    <span className={styles.badge}>
      <TabIcon name={name} />
    </span>
  );
}

function whatFor(owed: Owed): string {
  return owed.bills === 1 ? billName(owed) : `${String(owed.bills)} bills`;
}

function lateText(owed: Owed, today: string): string {
  const late = `${daysText(daysBetween(owed.dueOn, today))} late`;
  return `${whatFor(owed)}, ${owed.bills === 1 ? '' : 'the oldest '}${late}`;
}

function untilText(days: number): string {
  if (days === 0) {
    return 'due today';
  }
  return days === 1 ? 'due tomorrow' : `due in ${daysText(days)}`;
}

function daysText(days: number): string {
  return days === 1 ? '1 day' : `${String(days)} days`;
}

/** Nothing for an HOA that has set no monthly amount. */
function nextDuesText({ toPay, credit, currency, refundRequested }: OwnBills): string | undefined {
  if (toPay.nextDues === null) {
    return undefined;
  }
  const { month, amount } = toPay.nextDues;
  const dues = `${monthName(month)} dues of ${formatAmount(amount, currency)} come on ${nearDay(month)}.`;
  // Credit that they asked to get back may be gone by then.
  return credit > 0 && !refundRequested
    ? `${dues} Your credit of ${formatAmount(credit, currency)} is used first.`
    : dues;
}
