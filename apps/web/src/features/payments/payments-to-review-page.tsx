import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { DeskPage, Sheet } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Pager, Row, Rows } from '../../components/rows.tsx';
import { formatDay } from '../../lib/dates.ts';
import { formatAmount } from '../../lib/money.ts';
import { PAGE_SIZE } from '../../lib/paging.ts';
import { methodName } from './payment-words.ts';
import styles from './payments.module.css';
import { ReportButton } from './report-button.tsx';
import { fetchRefundRequests, fetchWaitingPayments } from './payments-api.ts';

/** The payments that wait for an HOA Admin, the longest waiting first. */
export function PaymentsToReviewPage() {
  const [page, setPage] = useState(1);
  const waiting = useQuery({
    queryKey: ['payments', 'waiting', page],
    queryFn: ({ signal }) => fetchWaitingPayments(page, signal),
    placeholderData: keepPreviousData,
  });

  return (
    <DeskPage
      title="Payments to review"
      summary="Check each one against your own GCash or bank records before you approve."
      action={<ReportButton />}
    >
      <Sheet title="Waiting for you">
        <Loaded query={waiting}>
          {({ items, total }) => (
            <>
              {total === 0 ? <p className={styles.intro}>No payments are waiting.</p> : null}
              <Rows label="Payments to review">
                {items.map(({ id, lot, amountClaimed, currency, method, paidOn }) => (
                  <Row
                    key={id}
                    title={lot.name}
                    amount={formatAmount(amountClaimed, currency)}
                    line={`${methodName(method)} · paid ${formatDay(paidOn)}`}
                    end={
                      <Link
                        to={`/payments/${String(id)}`}
                        aria-label={`Review ${formatAmount(amountClaimed, currency)} from ${lot.name}`}
                        className={styles.link}
                      >
                        Review
                      </Link>
                    }
                  />
                ))}
              </Rows>
              <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
            </>
          )}
        </Loaded>
      </Sheet>
      <RefundsToSend />
    </DeskPage>
  );
}

/** Members who want their credit back. Nothing is shown when nobody asked. */
function RefundsToSend() {
  const [page, setPage] = useState(1);
  const requests = useQuery({
    queryKey: ['payments', 'refund-requests', page],
    queryFn: ({ signal }) => fetchRefundRequests(page, signal),
    placeholderData: keepPreviousData,
  });

  return (
    <Loaded query={requests}>
      {({ items, total }) =>
        total === 0 ? null : (
          <Sheet title="Credit to send back">
            <Rows label="Refund requests">
              {items.map(({ id, lot, credit, currency }) => (
                <Row
                  key={id}
                  title={lot.name}
                  amount={formatAmount(credit, currency)}
                  line="A member asked for this credit back"
                  end={
                    <Link
                      to={`/dues/lots/${String(lot.id)}`}
                      aria-label={`Record a refund for ${lot.name}`}
                      className={styles.link}
                    >
                      Record refund
                    </Link>
                  }
                />
              ))}
            </Rows>
            <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
          </Sheet>
        )
      }
    </Loaded>
  );
}
