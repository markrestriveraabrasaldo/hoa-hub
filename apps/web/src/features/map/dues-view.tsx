import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { Button, ButtonLink } from '../../components/button.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Leaders, Row, Rows, Stamp } from '../../components/rows.tsx';
import { Warning } from '../../components/slip.tsx';
import { formatAmount } from '../../lib/money.ts';
import styles from './dues-view.module.css';
import { DUES_STATUSES, DUES_WORDS, type DuesOfLots, type DuesStatus } from './dues.ts';
import { type DuesView, fetchDuesView, fetchLotPanel, type PublishedLot } from './map-api.ts';

const STAMPS = {
  paid_up: 'good',
  due: 'review',
  partly_paid: 'problem',
  overdue: 'problem',
  no_bills: 'closed',
} as const satisfies Record<DuesStatus, string>;
const RESIDENCY = { owner: 'Owner', tenant: 'Tenant' } as const;

/** The dues of the lots on the map. Worked out anew each time the dues view opens. */
export function useDues(hoaId: number, isShown: boolean) {
  const query = useQuery({
    queryKey: ['map', 'dues', hoaId],
    queryFn: ({ signal }) => fetchDuesView(hoaId, signal),
    enabled: isShown,
  });
  // After a failure, colors from before could be wrong by now.
  const lots = isShown && !query.isError ? query.data?.lots : undefined;
  const colors = useMemo(
    (): DuesOfLots | undefined =>
      lots === undefined ? undefined : new Map(lots.map(({ key, status }) => [key, status])),
    [lots],
  );
  return { query, lots, colors };
}

/** What the colors mean, or why there are none. */
export function DuesLegend({ query }: { readonly query: ReturnType<typeof useDues>['query'] }) {
  if (query.isError) {
    return (
      <div className={styles.unavailable}>
        <Warning>Dues status unavailable. The map shows without it.</Warning>
        <Button kind="secondary" busy={query.isFetching} onPress={() => void query.refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  if (query.isPending) {
    return <output className={styles.legend}>Loading dues…</output>;
  }
  return (
    <ul aria-label="What the colors mean" className={styles.legend}>
      {DUES_STATUSES.map((status) => (
        <li key={status} className={styles.meaning}>
          <span aria-hidden="true" className={`${styles.swatch} ${styles[status]}`} />
          {DUES_WORDS[status]}
        </li>
      ))}
    </ul>
  );
}

/** A tapped lot in the dues view: how it is doing, who lives there and the way to its bills. */
export function LotDuesSheet({
  hoaId,
  lot: { name, street },
  dues,
}: {
  readonly hoaId: number;
  readonly lot: PublishedLot;
  readonly dues: DuesView['lots'][number];
}) {
  const { lotId, status } = dues;
  const panel = useQuery({
    queryKey: ['map', 'dues', hoaId, 'lot', lotId],
    queryFn: ({ signal }) => fetchLotPanel(hoaId, lotId, signal),
  });
  return (
    <div className={styles.sheet}>
      <div className={styles.head}>
        <h2 className={styles.name}>{name}</h2>
        <Stamp kind={STAMPS[status]}>{DUES_WORDS[status]}</Stamp>
      </div>
      {street === null ? null : <p className={styles.line}>{street}</p>}
      <Loaded query={panel}>
        {({ balance, currency, members }) => (
          <>
            <Leaders items={[{ label: 'Balance', value: formatAmount(balance, currency) }]} />
            <h3 className={styles.heading}>Members</h3>
            {members.length === 0 ? (
              <p className={styles.line}>Nobody has joined for this lot yet.</p>
            ) : (
              <Rows label={`Members of ${name}`}>
                {members.map((member, index) => (
                  <Row
                    // Two people in one lot can have the same name, and the list does not change.
                    key={index}
                    title={member.name}
                    {...(member.residency === null ? {} : { line: RESIDENCY[member.residency] })}
                  />
                ))}
              </Rows>
            )}
          </>
        )}
      </Loaded>
      <ButtonLink kind="secondary" to={`/dues/lots/${String(lotId)}`}>
        Open this lot’s bills
      </ButtonLink>
    </div>
  );
}
