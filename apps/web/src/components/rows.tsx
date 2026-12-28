import type { ReactNode } from 'react';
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
  readonly line?: string;
  /** A stamp or a button, at the end of the row. */
  readonly end?: ReactNode;
}

export function Row({ title, line, end }: RowProps) {
  return (
    <li className={styles.row}>
      <div className={styles.text}>
        <p className={styles.title}>{title}</p>
        {line === undefined ? null : <p className={styles.line}>{line}</p>}
      </div>
      {end === undefined ? null : <div className={styles.end}>{end}</div>}
    </li>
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
  readonly kind: 'waiting' | 'problem';
  readonly children: string;
}) {
  return <span className={`${styles.stamp} ${styles[kind]}`}>{children}</span>;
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
