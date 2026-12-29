import { type ReactNode, use } from 'react';
import { Link } from 'react-router';
import { InFrame } from './in-frame.ts';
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
  /** Without a side menu, and still too much for one sheet of paper on a wide screen. */
  readonly isOpen?: boolean;
  readonly children: ReactNode;
}

/**
 * A phone screen from the design: top bar, then one column. On a wide screen
 * it fills the room beside the side menu, or is a sheet of paper where there
 * is no menu.
 */
export function Screen({
  title,
  kicker,
  backTo,
  action,
  isFull = false,
  isOpen = false,
  children,
}: ScreenProps) {
  const isInFrame = use(InFrame);
  const look = isInFrame ? styles.framed : isOpen ? styles.open : styles.paper;
  return (
    <div className={[styles.screen, look, isFull ? styles.full : ''].join(' ')}>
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

/** Two parts of a screen side by side where there is room. On a phone they are one column. */
export function Columns({
  first,
  children,
}: {
  readonly first: ReactNode;
  /** Left out, the first part keeps its width. */
  readonly children?: ReactNode;
}) {
  return (
    <div className={styles.columns}>
      <div className={styles.first}>{first}</div>
      {children === undefined || children === null ? null : (
        <div className={styles.second}>{children}</div>
      )}
    </div>
  );
}

/** A white sheet around a form or a list on a wide screen. A phone shows it on the page itself. */
export function Paper({
  isWide = false,
  children,
}: {
  /** As wide as the page, for a list. */
  readonly isWide?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <div className={isWide ? styles.sheet : `${styles.sheet} ${styles.narrow}`}>{children}</div>
  );
}
