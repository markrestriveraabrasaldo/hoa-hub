import type { ReactNode } from 'react';
import { Link } from 'react-router';
import styles from './screen.module.css';

interface ScreenProps {
  readonly title: string;
  /** Where Back goes. Left out on a screen that is a starting point. */
  readonly backTo?: string;
  readonly children: ReactNode;
}

/** A phone screen from the design: top bar, then one column. On a wide screen the column is centered. */
export function Screen({ title, backTo, children }: ScreenProps) {
  return (
    <div className={styles.screen}>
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
        <h1 className={styles.title}>{title}</h1>
      </header>
      <main className={styles.main}>{children}</main>
    </div>
  );
}

/** The main button and at most one line under it, at the bottom of the screen within thumb reach. */
export function ActionArea({ children }: { readonly children: ReactNode }) {
  return <div className={styles.actions}>{children}</div>;
}
