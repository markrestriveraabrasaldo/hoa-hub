import type { ReactNode } from 'react';
import styles from './statement.module.css';

interface StatementProps {
  readonly title: string;
  /** What it is for, larger than the lines. */
  readonly name?: string;
  readonly lines: readonly { readonly label: string; readonly amount: string }[];
  /** The last line, under a rule. */
  readonly total: { readonly label: string; readonly amount: ReactNode };
  /** What to do about it, such as paying. */
  readonly children?: ReactNode;
}

/** A sheet with amounts and what they come to, torn off at the bottom like a statement of account. */
export function Statement({ title, name, lines, total, children }: StatementProps) {
  return (
    <section className={styles.torn}>
      <div className={styles.sheet}>
        <h2 className={styles.title}>{title}</h2>
        {name === undefined ? null : <p className={styles.name}>{name}</p>}
        <dl className={styles.lines}>
          {lines.map(({ label, amount }) => (
            <div key={label} className={styles.line}>
              <dt>{label}</dt>
              <dd>{amount}</dd>
            </div>
          ))}
          <div className={`${styles.line} ${styles.total}`}>
            <dt>{total.label}</dt>
            <dd>{total.amount}</dd>
          </div>
        </dl>
        {children}
      </div>
    </section>
  );
}
