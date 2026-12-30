import type { ReactNode } from 'react';
import styles from './letter.module.css';

/** What someone was sent, or has to look for in their mail. */
export function Letter({
  kicker,
  title,
  children,
}: {
  readonly kicker: string;
  readonly title: string;
  readonly children: ReactNode;
}) {
  return (
    <section aria-label={kicker} className={`${styles.letter} ${styles.airmail}`}>
      <p className={styles.kicker}>{kicker}</p>
      <h2 className={styles.title}>{title}</h2>
      <p className={styles.text}>{children}</p>
    </section>
  );
}
