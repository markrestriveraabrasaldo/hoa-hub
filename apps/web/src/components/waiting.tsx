import styles from './waiting.module.css';

/** What is coming: a list of rows, the stubs of passes, or a statement with its bills. */
export type Shape = 'rows' | 'stubs' | 'statement';

const FOUR = [0, 1, 2, 3];

/** Grey shapes like what is still loading, where it will stand. A screen reader says so in words. */
export function Waiting({ shape = 'rows' }: { readonly shape?: Shape }) {
  return (
    <output className={`${styles.waiting} ${styles[shape]}`}>
      <span className={styles.words}>Loading…</span>
      {shape === 'statement' ? (
        <>
          <span className={styles.paper}>
            <span className={styles.line} />
            <span className={styles.line} />
            <span className={styles.button} />
          </span>
          <span className={styles.paper}>
            {FOUR.map((line) => (
              <span key={line} className={styles.line} />
            ))}
          </span>
        </>
      ) : (
        FOUR.map((line) => <span key={line} className={styles.item} />)
      )}
    </output>
  );
}
