import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { Sheet } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Pager, Row, Rows, Stamp } from '../../components/rows.tsx';
import { formatDay } from '../../lib/dates.ts';
import { formatAmount } from '../../lib/money.ts';
import { PAGE_SIZE } from '../../lib/paging.ts';
import { methodName, stampOf } from './payment-words.ts';
import styles from './payments.module.css';
import { fetchPayments, type Payment } from './payments-api.ts';

/** What was paid for a lot, newest first. A member gets what was paid since they joined. */
export function PaymentList({
  lotId,
  detailsAt,
}: {
  readonly lotId: number;
  /** Where the details of a payment are, without its id. */
  readonly detailsAt: '/bills/payments' | '/payments';
}) {
  const [page, setPage] = useState(1);
  const history = useQuery({
    queryKey: ['payments', 'lot', lotId, page],
    queryFn: ({ signal }) => fetchPayments(lotId, page, signal),
    placeholderData: keepPreviousData,
  });

  return (
    <Loaded query={history}>
      {({ items, total }) =>
        total === 0 ? (
          <p className={styles.intro}>No payments yet.</p>
        ) : (
          <Sheet title="Payments, latest first">
            <Rows label="Payments">
              {items.map((payment) => (
                <PaymentRow key={payment.id} payment={payment} detailsAt={detailsAt} />
              ))}
            </Rows>
            <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
          </Sheet>
        )
      }
    </Loaded>
  );
}

function PaymentRow({
  payment,
  detailsAt,
}: {
  readonly payment: Payment;
  readonly detailsAt: string;
}) {
  // The full words of a waiting payment leave no room for the rest of the row on a phone.
  const { kind, word } = stampOf(payment);
  const method = methodName(payment.method);
  const paidOn = formatDay(payment.paidOn);
  const amount = formatAmount(payment.amountReceived ?? payment.amountClaimed, payment.currency);
  return (
    <Row
      title={method}
      amount={amount}
      line={[`paid ${paidOn}`, payment.referenceNumber].filter(Boolean).join(' · ')}
      end={<Stamp kind={kind}>{payment.status === 'pending' ? 'Waiting' : word}</Stamp>}
    >
      <Link
        to={`${detailsAt}/${String(payment.id)}`}
        aria-label={`Details of ${amount} paid ${paidOn}`}
        className={styles.link}
      >
        Details
      </Link>
    </Row>
  );
}
