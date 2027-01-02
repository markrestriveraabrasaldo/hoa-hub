import { useQuery } from '@tanstack/react-query';
import { CloseLook } from '../../components/close-look.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { PhotoPrint, Tray } from '../../components/photo-print.tsx';
import { formatDay } from '../../lib/dates.ts';
import { formatAmount } from '../../lib/money.ts';
import { fetchOwnReceiptUrl, fetchReceiptUrl, type PaymentReview } from './payments-api.ts';
import styles from './receipt-photo.module.css';

/** The photo of a receipt. Large, it is over what the member typed, to compare the two. */
export function ReceiptPhoto({ payment }: { readonly payment: PaymentReview }) {
  const { id, lot, amountClaimed, currency, paidOn, referenceNumber } = payment;
  const photo = useQuery({
    queryKey: ['receipt', id],
    queryFn: () => fetchReceiptUrl(id),
    // The link stops working after a minute, so it is never used again later.
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  return (
    <Loaded query={photo}>
      {(url) => (
        <div className={styles.photo}>
          <Tray>
            <PhotoPrint
              title={`Receipt from ${lot.name}`}
              picture={<img src={url} alt="Receipt from the member" />}
              large={
                <CloseLook
                  url={url}
                  alt="Receipt from the member, large"
                  onExpired={() => void photo.refetch()}
                />
              }
              under={
                <div className={styles.typed}>
                  <p>What the member typed</p>
                  <dl>
                    <div>
                      <dt>Amount</dt>
                      <dd>{formatAmount(amountClaimed, currency)}</dd>
                    </div>
                    <div>
                      <dt>Date paid</dt>
                      <dd>{formatDay(paidOn)}</dd>
                    </div>
                    <div>
                      <dt>Reference</dt>
                      <dd>{referenceNumber ?? 'None'}</dd>
                    </div>
                  </dl>
                </div>
              }
            />
          </Tray>
        </div>
      )}
    </Loaded>
  );
}

/** The same for the person who sent it, with nothing to compare. */
export function OwnReceiptPhoto({ id }: { readonly id: number }) {
  const photo = useQuery({
    queryKey: ['own-receipt', id],
    queryFn: () => fetchOwnReceiptUrl(id),
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  return (
    <Loaded query={photo}>
      {(url) => (
        <div className={styles.photo}>
          <Tray>
            <PhotoPrint
              title="Your receipt"
              picture={<img src={url} alt="Your receipt" />}
              large={
                <CloseLook
                  url={url}
                  alt="Your receipt, large"
                  onExpired={() => void photo.refetch()}
                />
              }
            />
          </Tray>
        </div>
      )}
    </Loaded>
  );
}
