import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { DeskPage, Sheet } from '../../components/desk.tsx';
import { Drawer, DrawerHint, WithDrawer } from '../../components/drawer.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Pager, Row, RowButton, RowLink, Rows } from '../../components/rows.tsx';
import { useOpened } from '../../hooks/use-opened.ts';
import { formatDay } from '../../lib/dates.ts';
import { formatAmount } from '../../lib/money.ts';
import { PAGE_SIZE } from '../../lib/paging.ts';
import { methodName } from './payment-words.ts';
import styles from './payments.module.css';
import { ReportButton } from './report-button.tsx';
import { ReviewInDrawer } from './review-page.tsx';
import { fetchRefundRequests, fetchWaitingPayments } from './payments-api.ts';

/** The payments that wait for an HOA Admin, the longest waiting first. */
export function PaymentsToReviewPage() {
  const [page, setPage] = useState(1);
  const opened = useOpened<number>();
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
      <WithDrawer
        beside={
          opened.item === null ? (
            waiting.data?.total === 0 ? null : (
              <DrawerHint>
                Press a payment to see its receipt, then approve or reject it.
              </DrawerHint>
            )
          ) : (
            <Drawer label="Payment" onClose={opened.close}>
              <ReviewInDrawer key={opened.item} id={opened.item} />
            </Drawer>
          )
        }
      >
        <Loaded query={waiting} shape="stubs">
          {({ items, total }) => (
            <>
              {total === 0 ? <p className={styles.intro}>No payments are waiting.</p> : null}
              <ul aria-label="Payments to review" className={styles.slips}>
                {items.map(({ id, lot, amountClaimed, currency, method, paidOn }) => (
                  <li
                    key={id}
                    className={id === opened.item ? `${styles.slip} ${styles.picked}` : styles.slip}
                  >
                    <div className={styles.slipText}>
                      <p className={styles.slipName}>{lot.name}</p>
                      <p className={styles.helper}>
                        {methodName(method)} · paid {formatDay(paidOn)}
                      </p>
                    </div>{' '}
                    <span className={styles.slipAmount}>
                      {formatAmount(amountClaimed, currency)}
                    </span>
                    <RowButton
                      label={`Review ${formatAmount(amountClaimed, currency)} from ${lot.name}`}
                      isOpen={id === opened.item}
                      onPress={(button) => {
                        opened.show(id, button);
                      }}
                    />
                  </li>
                ))}
              </ul>
              <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
            </>
          )}
        </Loaded>
      </WithDrawer>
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
                    <RowLink
                      to={`/dues/lots/${String(lot.id)}`}
                      label={`Record a refund for ${lot.name}`}
                    >
                      Record refund
                    </RowLink>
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
