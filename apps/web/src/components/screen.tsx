import type { ReactNode } from 'react';
import { Link } from 'react-router';
import styles from './screen.module.css';

interface ScreenProps {
  readonly title: string;
  /** The line above the title, such as the lot it is about. */
  readonly kicker?: string | undefined;
  /** Where Back goes. Left out on a screen that is a starting point. */
  readonly backTo?: string;
  /** A button at the end of the top bar, such as the one that adds something. */
  readonly action?: ReactNode;
  /** What is on it fills the screen to its edges, over the tabs, such as a map. */
  readonly isFull?: boolean;
  readonly children: ReactNode;
}

/** A phone screen from the design: top bar, then one column. On a wide screen the column is centered. */
export function Screen({ title, kicker, backTo, action, isFull = false, children }: ScreenProps) {
  return (
    <div className={isFull ? `${styles.screen} ${styles.full}` : styles.screen}>
      {/* React puts this in the page's head. */}
      <title>{`${title} · HOA Hub`}</title>
      <header className={styles.topBar}>
        {backTo === undefined ? null : (
          <Link to={backTo} aria-label="Back" className={styles.back}>
            <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </Link>
        )}
        <div>
          {kicker === undefined ? null : <p className={styles.kicker}>{kicker}</p>}
          <h1 className={styles.title}>{title}</h1>
        </div>
        {action === undefined ? null : <div className={styles.action}>{action}</div>}
      </header>
      <main className={styles.main}>{children}</main>
    </div>
  );
}

/** The main button and at most one line under it, at the bottom of the screen within thumb reach. */
export function ActionArea({ children }: { readonly children: ReactNode }) {
  return <div className={styles.actions}>{children}</div>;
}
