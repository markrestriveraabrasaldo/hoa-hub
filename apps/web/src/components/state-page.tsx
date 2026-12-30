import type { ReactNode } from 'react';
import styles from './state-page.module.css';

/** A page that only says what happened, in the middle of the screen. */
export function StatePage({
  title,
  children,
}: {
  /** For the browser's tab. */
  readonly title: string;
  readonly children: ReactNode;
}) {
  return (
    <main className={styles.page}>
      <title>{`${title} · HOA Hub`}</title>
      <div className={styles.middle}>{children}</div>
    </main>
  );
}
