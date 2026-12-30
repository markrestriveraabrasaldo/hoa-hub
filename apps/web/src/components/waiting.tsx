import styles from './waiting.module.css';

/** Soft lines where something is still loading. A screen reader says so in words. */
export function Waiting() {
  return (
    <output className={styles.waiting}>
      <span className={styles.words}>Loading…</span>
      {[0, 1, 2, 3].map((line) => (
        <span key={line} className={styles.line} />
      ))}
    </output>
  );
}
