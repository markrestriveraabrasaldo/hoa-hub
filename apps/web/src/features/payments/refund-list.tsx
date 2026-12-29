import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../components/button.tsx';
import { useSayDone } from '../../components/done-slip.tsx';
import { Sheet } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { FormRow, Pager, Row, Rows, Stamp } from '../../components/rows.tsx';
import { formatDay } from '../../lib/dates.ts';
import { formatAmount } from '../../lib/money.ts';
import { PAGE_SIZE } from '../../lib/paging.ts';
import { methodName } from './payment-words.ts';
import { fetchRefunds, type Refund, reverseRefund } from './payments-api.ts';
import { ReasonForm } from '../../components/reason-form.tsx';
import { useMoneyRefresh } from './use-money-refresh.ts';

interface RefundListProps {
  readonly lotId: number;
  /** Only an HOA Admin can undo one. */
  readonly canReverse?: boolean;
}

/** Credit that was sent back to a lot. Nothing is shown when there was none. */
export function RefundList({ lotId, canReverse = false }: RefundListProps) {
  const [page, setPage] = useState(1);
  const [reversing, setReversing] = useState<number | null>(null);
  const refunds = useQuery({
    queryKey: ['refunds', lotId, page],
    queryFn: ({ signal }) => fetchRefunds(lotId, page, signal),
    placeholderData: keepPreviousData,
  });

  return (
    <Loaded query={refunds}>
      {({ items, total }) =>
        total === 0 ? null : (
          <Sheet title="Refunds, latest first">
            <Rows label="Refunds">
              {items.map((refund) =>
                reversing === refund.id ? (
                  <FormRow key={refund.id}>
                    <ReverseForm
                      refund={refund}
                      onDone={() => {
                        setReversing(null);
                      }}
                    />
                  </FormRow>
                ) : (
                  <RefundRow
                    key={refund.id}
                    refund={refund}
                    onReverse={
                      canReverse && refund.reversalReason === null
                        ? () => {
                            setReversing(refund.id);
                          }
                        : undefined
                    }
                  />
                ),
              )}
            </Rows>
            <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
          </Sheet>
        )
      }
    </Loaded>
  );
}

function RefundRow({
  refund,
  onReverse,
}: {
  readonly refund: Refund;
  readonly onReverse: (() => void) | undefined;
}) {
  const { currency, method, referenceNumber, recordedAt, reversalReason } = refund;
  const amount = formatAmount(refund.amount, currency);
  const line = [`sent back ${formatDay(recordedAt)}`, referenceNumber, reversalReason];
  return (
    <Row
      title={methodName(method)}
      amount={amount}
      line={line.filter((part) => part !== null).join(' · ')}
      end={
        <>
          {reversalReason === null ? null : <Stamp kind="problem">Reversed</Stamp>}
          {onReverse === undefined ? null : (
            <Button
              kind="destructive"
              label={`Reverse the refund of ${amount}`}
              onPress={onReverse}
            >
              Reverse
            </Button>
          )}
        </>
      }
    />
  );
}

function ReverseForm({ refund, onDone }: { readonly refund: Refund; readonly onDone: () => void }) {
  const refresh = useMoneyRefresh();
  const sayDone = useSayDone();
  const reverse = useMutation({
    mutationFn: reverseRefund,
    onSuccess: async () => {
      await refresh();
      sayDone('The refund is reversed. The credit is back.');
      onDone();
    },
  });
  return (
    <ReasonForm
      sendWord="Reverse refund"
      hint="The credit comes back to the lot. Its members see this reason."
      busy={reverse.isPending}
      error={reverse.error}
      onSend={(reason) => {
        reverse.mutate({ id: refund.id, reason });
      }}
      onBack={onDone}
    />
  );
}
