import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useParams } from 'react-router';
import { Sheet } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Pager, Row, Rows, Stamp } from '../../components/rows.tsx';
import { LOAD_ONCE, SupportDesk } from '../../components/support-desk.tsx';
import { formatDay } from '../../lib/dates.ts';
import { formatAmount } from '../../lib/money.ts';
import { fetchHoaName } from '../../lib/hoa-name.ts';
import { PAGE_SIZE } from '../../lib/paging.ts';
import { methodName, stampOf } from './payment-words.ts';
import styles from './payments.module.css';
import {
  fetchSupportPayments,
  fetchSupportReceiptUrl,
  type SupportPayment,
} from './payments-api.ts';
import { ReceiptButton } from './receipt-button.tsx';

/** A Product Owner's look at the payments of one HOA. There is nothing to change here. */
export function SupportPaymentsPage() {
  const { id = '' } = useParams();
  const [page, setPage] = useState(1);
  const hoa = useQuery({
    queryKey: ['hoas', 'name', id],
    queryFn: ({ signal }) => fetchHoaName(id, signal),
  });
  const payments = useQuery({
    queryKey: ['support', id, 'payments', page],
    queryFn: () => fetchSupportPayments(id, page),
    placeholderData: keepPreviousData,
    ...LOAD_ONCE,
  });

  return (
    <SupportDesk hoaId={id} hoaName={hoa.data?.name}>
      <Sheet title="Payments, latest first">
        <Loaded query={payments}>
          {({ items, total }) => (
            <>
              {total === 0 ? <p className={styles.intro}>No payments yet.</p> : null}
              <Rows label="Payments">
                {items.map((payment) => (
                  <PaymentRow key={payment.id} hoaId={id} payment={payment} />
                ))}
              </Rows>
              <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
            </>
          )}
        </Loaded>
      </Sheet>
    </SupportDesk>
  );
}

function PaymentRow({
  hoaId,
  payment,
}: {
  readonly hoaId: string;
  readonly payment: SupportPayment;
}) {
  const { id, lot, amountClaimed, amountReceived, currency, method, paidOn } = payment;
  const { kind, word } = stampOf(payment);
  const amount = formatAmount(amountReceived ?? amountClaimed, currency);
  const line = [
    payment.submittedBy ?? 'Former resident',
    methodName(method),
    `paid ${formatDay(paidOn)}`,
    payment.referenceNumber,
    payment.reversalReason ?? payment.rejectionReason,
  ];
  return (
    <Row
      title={lot.name}
      amount={amount}
      line={line.filter((part) => part !== null).join(' · ')}
      end={
        <>
          {/* As in `PaymentList`: the full words leave no room for the rest on a phone. */}
          <Stamp kind={kind}>{payment.status === 'pending' ? 'Waiting' : word}</Stamp>
          {payment.hasReceipt ? (
            <ReceiptButton
              load={() => fetchSupportReceiptUrl(hoaId, id)}
              label={`Download the receipt of ${amount} from ${lot.name}`}
            >
              Receipt
            </ReceiptButton>
          ) : null}
        </>
      }
    />
  );
}
