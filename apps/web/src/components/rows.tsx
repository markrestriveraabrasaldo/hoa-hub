import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Arrow } from './arrow.tsx';
import { Button } from './button.tsx';
import styles from './rows.module.css';

/** A list of rows divided by dotted rules. */
export function Rows({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <ul aria-label={label} className={styles.rows}>
      {children}
    </ul>
  );
}

interface RowProps {
  readonly title: string;
  /** An amount of money, joined to the title by dots. */
  readonly amount?: string;
  readonly line?: string;
  /** More about the row, under the line. */
  readonly children?: ReactNode;
  /** A stamp, a button or a `RowLink`, at the end of the row. */
  readonly end?: ReactNode;
  /** What belongs to the row, across its whole width: a form, or rows inside it. */
  readonly below?: ReactNode;
  /** Shades the whole row, to show that `below` belongs to it. For a row in a `Sheet`. */
  readonly isOpen?: boolean;
}

export function Row({ title, amount, line, children, end, below, isOpen = false }: RowProps) {
  return (
    <li className={isOpen ? `${styles.row} ${styles.open}` : styles.row}>
      <div className={styles.text}>
        <p className={amount === undefined ? styles.title : `${styles.title} ${styles.withAmount}`}>
          <span>{title}</span>
          {amount === undefined ? null : <span className={styles.amount}>{amount}</span>}
        </p>
        {line === undefined ? null : <p className={styles.line}>{line}</p>}
        {children}
      </div>
      {end === undefined ? null : <div className={styles.end}>{end}</div>}
      {below === undefined ? null : <div className={styles.below}>{below}</div>}
    </li>
  );
}

/** Opens what the row is about. Pressing anywhere on the row does it, so a row has one at most. */
export function RowLink({
  to,
  label,
  children,
}: {
  readonly to: string;
  /** What a screen reader says: every row has the same word on it. */
  readonly label: string;
  readonly children: string;
}) {
  return (
    <Link to={to} aria-label={label} className={styles.link}>
      {children}
      <Arrow points="on" />
    </Link>
  );
}

/** A row that holds a form, such as the one being edited. */
export function FormRow({ children }: { readonly children: ReactNode }) {
  return <li className={styles.formRow}>{children}</li>;
}

/** A status in a word and a color, turned a little like a rubber stamp. */
export function Stamp({
  kind,
  children,
}: {
  readonly kind: 'waiting' | 'review' | 'problem' | 'good' | 'closed';
  readonly children: string;
}) {
  return <span className={`${styles.stamp} ${styles[kind]}`}>{children}</span>;
}

/** Labels and values with dots between them, like a receipt. */
export function Leaders({
  items,
}: {
  readonly items: readonly { readonly label: string; readonly value: ReactNode }[];
}) {
  return (
    <dl className={styles.leaders}>
      {items.map(({ label, value }) => (
        <div key={label} className={styles.leader}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

interface PagerProps {
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly onPage: (page: number) => void;
}

/** Moves through a long list. Shows nothing when everything fits on one page. */
export function Pager({ page, pageSize, total, onPage }: PagerProps) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages === 1 && page === 1) {
    return null;
  }
  return (
    <div className={styles.pager}>
      <Button
        kind="secondary"
        busy={page <= 1}
        onPress={() => {
          onPage(page - 1);
        }}
      >
        Previous
      </Button>
      <span>
        Page {page} of {pages}
      </span>
      <Button
        kind="secondary"
        busy={page >= pages}
        onPress={() => {
          onPage(page + 1);
        }}
      >
        Next
      </Button>
    </div>
  );
}
