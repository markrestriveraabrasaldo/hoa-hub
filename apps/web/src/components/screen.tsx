import { type ReactNode, use } from 'react';
import { BarSays } from './bar-says.ts';
import { type BackTo, BackLink } from './back-link.tsx';
import { InFrame } from './in-frame.ts';
import { PageProblem } from './page-problem.tsx';
import { PagePerson } from './page-person.ts';
import { PageTop } from './page-top.ts';
import styles from './screen.module.css';

interface ScreenProps {
  readonly title: string;
  /** The line above the title, such as the lot it is about. */
  readonly kicker?: string | undefined;
  /** The screen this one was opened from. Left out on a screen that is a starting point. */
  readonly back?: BackTo;
  /** A button at the end of the top bar, such as the one that adds something. */
  readonly action?: ReactNode;
  /** Stands in for the bar with the title, which it has to have itself. */
  readonly top?: ReactNode;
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
  back,
  action,
  top,
  isFull = false,
  isOpen = false,
  children,
}: ScreenProps) {
  const isInFrame = use(InFrame);
  const pageTop = use(PageTop);
  // A page that was opened from another one has the way back instead.
  const person = use(PagePerson);
  const isSaid = use(BarSays).includes(kicker ?? '');
  const look = isInFrame ? styles.framed : isOpen ? styles.open : styles.paper;
  return (
    <div className={[styles.screen, look, isFull ? styles.full : ''].join(' ')}>
      {/* React puts this in the page's head. */}
      <title>{`${title} · HOA Hub`}</title>
      {back === undefined ? null : (
        <div className={styles.back}>
          <BackLink {...back} />
        </div>
      )}
      {top ?? (
        <header className={styles.topBar}>
          <div>
            {kicker === undefined || isSaid ? null : <p className={styles.kicker}>{kicker}</p>}
            <h1 className={styles.title}>{title}</h1>
          </div>
          {action === undefined && (person === null || back !== undefined) ? null : (
            <div className={styles.action}>
              {action}
              {back === undefined ? person : null}
            </div>
          )}
        </header>
      )}
      <main className={styles.main}>
        {/* A page that fills the screen, such as a map, has no room for it. */}
        {isFull ? null : pageTop}
        <PageProblem>{children}</PageProblem>
      </main>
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
