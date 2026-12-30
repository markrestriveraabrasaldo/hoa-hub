import { type ReactNode, useLayoutEffect, useRef } from 'react';
import { matchPath, NavLink, useLocation } from 'react-router';
import { type BackTo, BackLink } from './back-link.tsx';
import styles from './desk.module.css';

export interface MenuItem {
  readonly to: string;
  readonly label: string;
}

interface DeskProps {
  /** The line above the name, such as `HOA Admin`. */
  readonly kicker: string;
  readonly organisation: string;
  readonly menu: readonly MenuItem[];
  /** What the person can see here, for a role that sees little. */
  readonly note?: string;
  /** What sits at the end of the menu, such as Sign out. */
  readonly foot: ReactNode;
  readonly children: ReactNode;
}

/**
 * The frame for people who work at a desk: a side menu and the page beside
 * it. Under 760px the menu becomes a row above the page.
 */
export function Desk({ kicker, organisation, menu, note, foot, children }: DeskProps) {
  const { pathname } = useLocation();
  const nav = useRef<HTMLElement>(null);
  // On a phone the menu is one row, longer than the screen: the page it is at has to be in view.
  useLayoutEffect(() => {
    const row = nav.current;
    const at = menu.findIndex(({ to }) => matchPath({ path: to, end: false }, pathname) !== null);
    const item = row?.children[at];
    if (row && item) {
      const { left, width } = item.getBoundingClientRect();
      row.scrollLeft += left - row.getBoundingClientRect().left - (row.clientWidth - width) / 2;
    }
  }, [menu, pathname]);

  return (
    <div className={styles.desk}>
      <header className={styles.side}>
        <div>
          <p className={styles.kicker}>{kicker}</p>
          <p className={styles.organisation}>{organisation}</p>
        </div>
        <nav ref={nav} aria-label="Main" className={styles.menu}>
          {menu.map((item) => (
            <NavLink key={item.to} to={item.to} className={styles.item}>
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className={styles.foot}>
          {note === undefined ? null : <p className={styles.note}>{note}</p>}
          {foot}
        </div>
      </header>
      <main className={styles.main}>{children}</main>
    </div>
  );
}

interface DeskPageProps {
  readonly title: string;
  readonly summary: string;
  /** The page this one was opened from. Left out on a page in the side menu. */
  readonly back?: BackTo;
  /** The page's main action, at the top right. */
  readonly action?: ReactNode;
  readonly children: ReactNode;
}

export function DeskPage({ title, summary, back, action, children }: DeskPageProps) {
  return (
    <>
      <title>{`${title} · HOA Hub`}</title>
      {back === undefined ? null : <BackLink {...back} />}
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.title}>{title}</h1>
          <p className={styles.summary}>{summary}</p>
        </div>
        {action}
      </div>
      {children}
    </>
  );
}

/** Sheets side by side where there is room for them. */
export function Sheets({ children }: { readonly children: ReactNode }) {
  return <div className={styles.sheets}>{children}</div>;
}

/** A white sheet of paper with a small heading. */
export function Sheet({
  title,
  children,
}: {
  readonly title: string;
  readonly children: ReactNode;
}) {
  return (
    <section className={styles.sheet}>
      <h2 className={styles.sheetTitle}>{title}</h2>
      {children}
    </section>
  );
}
