import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Arrow } from '../../components/arrow.tsx';
import { Button } from '../../components/button.tsx';
import { Sheet, Sheets } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Pager, Row, RowLink, Rows } from '../../components/rows.tsx';
import { TabIcon } from '../../components/tab-icon.tsx';
import { TextField } from '../../components/text-field.tsx';
import { useSettled } from '../../hooks/use-settled.ts';
import { nearDay } from '../../lib/dates.ts';
import { formatAmount } from '../../lib/money.ts';
import styles from './balances.module.css';
import {
  fetchBalancePage,
  fetchLotTotals,
  type LotBalance,
  type LotTotals,
  type Owes,
} from './payments-api.ts';
import words from './payments.module.css';

/** Fewer than in other lists, because an HOA can have hundreds of lots and a phone is small. */
const LOTS_SHOWN = 10;

const LIST_OF: Readonly<Record<Owes | 'all', { readonly title: string; readonly none: string }>> = {
  all: { title: 'Balance of each lot', none: 'No lots yet.' },
  overdue: { title: 'Overdue lots, longest first', none: 'No lot is overdue.' },
  not_due: { title: 'Not due yet, soonest first', none: 'No lot has a bill that is not due yet.' },
};

/** What all lots owe together, and each lot. The address says which lots, so that going back finds them again. */
export function Balances() {
  const [address, setAddress] = useSearchParams();
  const list = useRef<HTMLDivElement>(null);
  const owes = owesFrom(address.get('owes'));
  const page = Math.max(1, Math.trunc(Number(address.get('page'))) || 1);
  const show = (next: { readonly owes: Owes | null; readonly page: number }) => {
    setAddress(
      {
        ...(next.owes === null ? {} : { owes: next.owes }),
        ...(next.page === 1 ? {} : { page: String(next.page) }),
      },
      { replace: true, preventScrollReset: true },
    );
  };

  return (
    <Sheets>
      <Totals
        owes={owes}
        onPick={(picked) => {
          show({ owes: picked, page: 1 });
        }}
      />
      <div ref={list} className={styles.list}>
        <Lots
          owes={owes}
          page={page}
          onSearch={() => {
            show({ owes, page: 1 });
          }}
          onAll={() => {
            show({ owes: null, page: 1 });
          }}
          onPage={(next) => {
            show({ owes, page: next });
            // The buttons are under the list, and the next lots start at its top.
            list.current?.scrollIntoView({ block: 'start' });
          }}
        />
      </div>
    </Sheets>
  );
}

function owesFrom(text: string | null): Owes | null {
  return text === 'overdue' || text === 'not_due' ? text : null;
}

interface TotalsProps {
  readonly owes: Owes | null;
  readonly onPick: (owes: Owes | null) => void;
}

function Totals({ owes, onPick }: TotalsProps) {
  const totals = useQuery({
    // Loaded again with the lots, whenever money moves.
    queryKey: ['lot-balances', { of: 'all lots' }],
    queryFn: ({ signal }) => fetchLotTotals(signal),
  });
  return (
    <Sheet title="All lots together">
      <Loaded query={totals}>
        {(loaded) =>
          loaded.overdue.amount + loaded.notDue.amount === 0 ? (
            <NothingOwed lots={loaded.lots} />
          ) : (
            <Owed totals={loaded} owes={owes} onPick={onPick} />
          )
        }
      </Loaded>
    </Sheet>
  );
}

function NothingOwed({ lots }: { readonly lots: number }) {
  return (
    <div className={styles.nothing}>
      <span aria-hidden="true" className={styles.badge}>
        <TabIcon name="tick" />
      </span>
      <div>
        <p className={styles.paid}>No lot owes anything</p>
        <p className={words.helper}>
          {lots === 0 ? 'There are no lots yet.' : `${lotsText(lots)}, all paid up.`}
        </p>
      </div>
    </div>
  );
}

function Owed({ totals, owes, onPick }: TotalsProps & { readonly totals: LotTotals }) {
  const { currency, overdue, notDue } = totals;
  const parts = [
    { kind: 'overdue', label: 'Overdue', look: styles.late, ...overdue },
    { kind: 'not_due', label: 'Not due yet', look: styles.due, ...notDue },
  ] as const;
  return (
    <div className={styles.owed}>
      <p className={styles.total}>
        <span>Still owed</span>
        <span className={styles.money}>
          {formatAmount(overdue.amount + notDue.amount, currency)}
        </span>
      </p>
      <div
        aria-hidden="true"
        className={styles.bar}
        style={{ '--overdue': overdue.amount, '--not-due': notDue.amount }}
      />
      {parts.map(({ kind, label, look, amount, lots }) =>
        lots === 0 ? null : (
          <button
            key={kind}
            type="button"
            aria-pressed={owes === kind}
            className={styles.part}
            onClick={() => {
              onPick(owes === kind ? null : kind);
            }}
          >
            <span className={styles.what}>
              <span className={look}>{label}</span> <small>{lotsText(lots)}</small>
            </span>{' '}
            <span className={styles.money}>{formatAmount(amount, currency)}</span>
            <Arrow points="on" />
          </button>
        ),
      )}
    </div>
  );
}

function lotsText(count: number): string {
  return count === 1 ? '1 lot' : `${String(count)} lots`;
}

interface LotsProps {
  readonly owes: Owes | null;
  readonly page: number;
  readonly onSearch: () => void;
  readonly onAll: () => void;
  readonly onPage: (page: number) => void;
}

function Lots({ owes, page, onSearch, onAll, onPage }: LotsProps) {
  const [typed, setTyped] = useState('');
  const search = useSettled(typed.trim());
  const balances = useQuery({
    queryKey: ['lot-balances', search, page, owes],
    queryFn: ({ signal }) => fetchBalancePage({ search, owes, page, pageSize: LOTS_SHOWN }, signal),
    // The lots stay while the next page or a search loads. Not when the list becomes about
    // something else: they would show under its title, with the wrong amounts.
    placeholderData: (shown, before) => (before?.queryKey[3] === owes ? shown : undefined),
  });
  const { title, none } = LIST_OF[owes ?? 'all'];

  return (
    <Sheet title={title}>
      <div className={styles.find}>
        <TextField
          label="Search lots"
          name="search"
          type="search"
          autoComplete="off"
          placeholder="Lot number or phase"
          onType={(text) => {
            setTyped(text);
            onSearch();
          }}
        />
        {owes === null ? null : (
          <Button kind="secondary" onPress={onAll}>
            Show all
          </Button>
        )}
      </div>
      <Loaded query={balances}>
        {({ items, total }) => (
          <>
            {total > 0 ? null : (
              <p className={words.intro}>{search === '' ? none : 'No lot matches your search.'}</p>
            )}
            <Rows label="Balances">
              {items.map((lot) => (
                <Row
                  key={lot.id}
                  title={lot.name}
                  amount={formatAmount(partOf(lot, owes), lot.currency)}
                  isQuiet={lot.balance === 0}
                  end={
                    <RowLink to={`/dues/lots/${String(lot.id)}`} label={`Bills of ${lot.name}`} />
                  }
                >
                  <LotLine lot={lot} owes={owes} />
                </Row>
              ))}
            </Rows>
            <Pager page={page} pageSize={LOTS_SHOWN} total={total} onPage={onPage} />
          </>
        )}
      </Loaded>
    </Sheet>
  );
}

/** What a lot owes of what the list is about. */
function partOf({ balance, overdue }: LotBalance, owes: Owes | null): number {
  return owes === null ? balance : owes === 'overdue' ? overdue : balance - overdue;
}

function LotLine({ lot, owes }: { readonly lot: LotBalance; readonly owes: Owes | null }) {
  const { balance, credit, currency, overdueSince, nextDueOn } = lot;
  if (overdueSince !== null && owes !== 'not_due') {
    return <p className={styles.late}>Overdue since {nearDay(overdueSince)}</p>;
  }
  if (balance > 0) {
    // Without a bill: credit that was sent back, and then its payment was reversed.
    return (
      <p className={styles.due}>
        {nextDueOn === null ? 'No due date' : `Due ${nearDay(nextDueOn)}`}
      </p>
    );
  }
  return (
    <p className={styles.paid}>
      {credit === 0 ? 'Paid up' : `Paid up, ${formatAmount(credit, currency)} credit`}
    </p>
  );
}
