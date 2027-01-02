import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Loaded } from '../../components/loaded.tsx';
import { PhotoPrint, Tray } from '../../components/photo-print.tsx';
import { formatDay } from '../../lib/dates.ts';
import { formatAmount } from '../../lib/money.ts';
import { fetchReceiptUrl, type PaymentReview } from './payments-api.ts';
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
              large={<Closer url={url} onExpired={() => void photo.refetch()} />}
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

/** A press zooms in on the place that was pressed. Then the browser scrolls it. */
function Closer({ url, onExpired }: { readonly url: string; readonly onExpired: () => void }) {
  const hasAsked = useRef(false);
  const [isClose, setIsClose] = useState(false);
  const view = useRef<HTMLDivElement>(null);
  const pressed = useRef({ x: 0.5, y: 0.5 });
  return (
    <div ref={view} className={styles.view}>
      <button
        type="button"
        aria-label={isClose ? 'Zoom out' : 'Zoom in'}
        className={isClose ? styles.close : undefined}
        onClick={({ clientX, clientY, currentTarget, detail }) => {
          const { left, top, width, height } = currentTarget.getBoundingClientRect();
          // The keyboard presses no place.
          pressed.current =
            detail === 0 || width === 0 || height === 0
              ? { x: 0.5, y: 0 }
              : { x: (clientX - left) / width, y: (clientY - top) / height };
          setIsClose(!isClose);
        }}
      >
        <img
          // A new one, which tells when it has its size.
          key={String(isClose)}
          ref={(image) => {
            const box = view.current;
            if (image !== null && box !== null && isClose) {
              box.scrollLeft = pressed.current.x * box.scrollWidth - box.clientWidth / 2;
              box.scrollTop = pressed.current.y * box.scrollHeight - box.clientHeight / 2;
            }
          }}
          src={url}
          alt="Receipt from the member, large"
          onError={() => {
            // A new link, and only once, because a photo that is gone fails each time.
            if (!hasAsked.current) {
              hasAsked.current = true;
              onExpired();
            }
          }}
        />
      </button>
    </div>
  );
}
