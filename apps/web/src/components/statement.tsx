import styles from './statement.module.css';

interface StatementProps {
  readonly title: string;
  readonly lines: readonly { readonly label: string; readonly amount: string }[];
  /** The last line, under a rule. */
  readonly total: { readonly label: string; readonly amount: string };
}

/** A sheet with amounts and what they come to, torn off at the bottom like a statement of account. */
export function Statement({ title, lines, total }: StatementProps) {
  return (
    <section className={styles.torn}>
      <div className={styles.sheet}>
        <h2 className={styles.title}>{title}</h2>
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
      </div>
    </section>
  );
}
