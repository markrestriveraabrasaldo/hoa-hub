import type { ReactNode } from 'react';
import { Sheet } from '../../components/desk.tsx';
import { Pager, Row, Rows, Stamp } from '../../components/rows.tsx';
import { Statement } from '../../components/statement.tsx';
import { formatDay, monthName } from '../../lib/dates.ts';
import { formatAmount } from '../../lib/money.ts';
import { PAGE_SIZE } from '../../lib/paging.ts';
import { useCount } from '../../lib/use-count.ts';
import styles from './payments.module.css';
import type { Bill, LotBills } from './payments-api.ts';

export function LotStatement({
  bills,
  children,
}: {
  readonly bills: LotBills;
  readonly children?: ReactNode;
}) {
  const { credit, balance, currency } = bills;
  return (
    <Statement
      title="Statement of account"
      lines={[{ label: 'Credit', amount: formatAmount(credit, currency) }]}
      total={{
        label: 'Balance',
        // Another lot has another balance, which nobody paid down to.
        amount: <Balance key={bills.lot.id} centavos={balance} currency={currency} />,
      }}
    >
      {children}
    </Statement>
  );
}

/** Counts down to what is still owed when a payment is approved. */
function Balance({ centavos, currency }: { readonly centavos: number; readonly currency: string }) {
  return formatAmount(useCount(centavos), currency);
}

interface BillListProps {
  readonly bills: LotBills;
  readonly page: number;
  readonly onPage: (page: number) => void;
}

/** One page of a lot's bills, latest due date first. */
export function BillList({ bills, page, onPage }: BillListProps) {
  const { items, total, currency } = bills;
  return (
    <Sheet title="Bills, latest first">
      {total === 0 ? <p className={styles.intro}>No bills yet.</p> : null}
      <Rows label="Bills">
        {items.map((bill) => (
          <Row
            key={bill.id}
            title={titleOf(bill)}
            amount={formatAmount(bill.amount, currency)}
            line={lineOf(bill, currency)}
            end={<StatusOf bill={bill} />}
          />
        ))}
      </Rows>
      <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={onPage} />
      <p className={styles.helper}>
        Money you pay goes to the oldest unpaid bill first. Extra becomes credit.
      </p>
    </Sheet>
  );
}

function titleOf({ month, description }: Bill): string {
  return month === null ? (description ?? 'Charge') : `${monthName(month)} dues`;
}

function lineOf({ kind, dueOn, amount, paid }: Bill, currency: string): string {
  return [
    kind === 'one_off' ? 'one-off' : null,
    `due ${formatDay(dueOn)}`,
    paid > 0 && paid < amount ? `${formatAmount(paid, currency)} paid` : null,
  ]
    .filter((part) => part !== null)
    .join(' · ');
}

function StatusOf({ bill }: { readonly bill: Bill }) {
  if (bill.paid >= bill.amount) {
    return <Stamp kind="good">Paid</Stamp>;
  }
  return bill.overdue ? <Stamp kind="problem">Overdue</Stamp> : <Stamp kind="review">Due</Stamp>;
}
