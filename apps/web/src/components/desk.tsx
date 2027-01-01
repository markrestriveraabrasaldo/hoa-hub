import { type ReactNode, use, useEffect, useId, useRef, useState } from 'react';
import { Link, matchPath, NavLink, useLocation } from 'react-router';
import { initialsOf } from '../lib/initials.ts';
import { shortCount } from '../lib/short-count.ts';
import { type BackTo, BackLink } from './back-link.tsx';
import styles from './desk.module.css';
import { PageProblem } from './page-problem.tsx';
import { PageTop } from './page-top.ts';
import { type IconName, TabIcon } from './tab-icon.tsx';
import { useTabMotion } from './use-tab-motion.ts';

export interface MenuItem {
  readonly to: string;
  readonly label: string;
  /**
   * For a page that is one of the bottom tabs on a phone. `label` is a word of
   * the full label, short enough for a tab. Four at most, first in the menu.
   */
  readonly tab?: { readonly label: string; readonly icon: IconName };
  /** How many things wait there, or are new on a page that is no tab. None shows nothing. */
  readonly count?: number | undefined;
}

/** Who is signed in. The name and the email come a moment after the page. */
interface DeskPerson {
  /** The page about them. */
  readonly to: string;
  readonly name?: string | undefined;
  readonly email?: string | undefined;
}

interface DeskProps {
  /** The line above the name, such as `HOA Admin`. */
  readonly kicker: string;
  readonly organisation: string;
  /** Stands in for the two lines above, for someone in several HOAs. */
  readonly bar?: ReactNode;
  readonly menu: readonly MenuItem[];
  readonly person: DeskPerson;
  /** What the person can see here, for a role that sees little. */
  readonly note?: string;
  /** What sits at the end of the menu, such as Sign out. */
  readonly foot: ReactNode;
  readonly children: ReactNode;
}

/**
 * The frame for people who work at a desk: a side menu that stays in view, and
 * the page beside it. Under 760px the menu becomes bottom tabs, what has no tab
 * is under More, and the initials of who is signed in hang in the top bar.
 */
export function Desk({ kicker, organisation, bar, menu, person, note, foot, children }: DeskProps) {
  const { pathname } = useLocation();
  // Where More was opened. Going to another page closes it.
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  const isOpen = openedAt === pathname;
  // The part of the page in view, which the page shrinks towards.
  const [scrolled, setScrolled] = useState(0);
  const more = useRef<HTMLButtonElement>(null);
  const restId = useId();
  const tabs = menu.filter(({ tab }) => tab !== undefined);
  const rest = menu.filter(({ tab }) => tab === undefined);
  const restCount = rest.reduce((sum, { count = 0 }) => sum + count, 0);
  const isAt = ({ to }: MenuItem) => matchPath({ path: to, end: false }, pathname) !== null;
  const isAtPerson = matchPath(person.to, pathname) !== null;
  const isAtRest = isAtPerson || rest.some(isAt);
  const pageTab = isAtRest ? tabs.length : tabs.findIndex(isAt);
  const litTab = isOpen ? tabs.length : pageTab;
  const motion = useTabMotion({ pathname, pageTab, litTab, count: tabs.length + 1 });
  const lookOf = (place: number) =>
    place === litTab ? `${styles.item} ${styles.on}` : styles.item;

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenedAt(null);
        more.current?.focus();
      }
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isOpen]);

  return (
    <div className={styles.desk} style={motion}>
      <header className={bar === undefined ? styles.side : `${styles.side} ${styles.withBar}`}>
        {bar ?? (
          <div>
            <p className={styles.kicker}>{kicker}</p>
            <p className={styles.organisation}>{organisation}</p>
          </div>
        )}
        <Link
          to={person.to}
          aria-label="Your account"
          aria-current={isAtPerson ? 'page' : undefined}
          className={styles.badge}
        >
          {person.name === undefined ? <TabIcon name="person" /> : initialsOf(person.name)}
        </Link>
        <nav
          aria-label="Main"
          className={litTab < 0 ? styles.menu : `${styles.menu} ${styles.lit}`}
        >
          {tabs.map(({ to, label, tab, count = 0 }, place) => (
            <NavLink
              key={to}
              to={to}
              aria-label={count === 0 ? label : `${label}, ${String(count)} waiting`}
              className={lookOf(place)}
            >
              {tab === undefined ? null : <TabIcon name={tab.icon} />}
              <span className={styles.full}>{label}</span>
              <span className={styles.short}>{tab?.label}</span>
              {count === 0 ? null : (
                // A new number is a new element, so that it moves when it changes.
                <span key={count} className={styles.count}>
                  {shortCount(count)}
                </span>
              )}
            </NavLink>
          ))}
          <button
            ref={more}
            type="button"
            aria-label={restCount === 0 ? undefined : `More, ${String(restCount)} new`}
            aria-expanded={isOpen}
            aria-controls={restId}
            // The page it is at has no tab of its own.
            aria-current={isAtRest}
            className={`${lookOf(tabs.length)} ${styles.more}`}
            onClick={() => {
              setScrolled(window.scrollY);
              setOpenedAt(isOpen ? null : pathname);
            }}
          >
            <TabIcon name="more" />
            More
            {restCount === 0 ? null : (
              <span key={restCount} className={styles.count}>
                {shortCount(restCount)}
              </span>
            )}
          </button>
          {isOpen ? (
            // Takes the press beside the sheet, so that it does not reach the page under it.
            <button
              type="button"
              aria-label="Close the menu"
              className={styles.shade}
              onClick={() => {
                setOpenedAt(null);
              }}
            />
          ) : null}
          <div id={restId} className={isOpen ? `${styles.rest} ${styles.open}` : styles.rest}>
            {rest.map(({ to, label, count = 0 }) => (
              <NavLink
                key={to}
                to={to}
                aria-label={count === 0 ? undefined : `${label}, ${String(count)} new`}
                className={styles.item}
                // Also for the page it is already at.
                onClick={() => {
                  setOpenedAt(null);
                }}
              >
                {label}
                {count === 0 ? null : (
                  <span key={count} className={styles.count}>
                    {shortCount(count)}
                  </span>
                )}
              </NavLink>
            ))}
            <div className={styles.foot}>
              {note === undefined ? null : <p className={styles.note}>{note}</p>}
              <NavLink
                to={person.to}
                className={styles.person}
                onClick={() => {
                  setOpenedAt(null);
                }}
              >
                <span aria-hidden="true" className={styles.initials}>
                  {person.name === undefined ? <TabIcon name="person" /> : initialsOf(person.name)}
                </span>
                <span className={styles.personText}>
                  <span className={styles.personName}>{person.name ?? 'Your account'}</span>{' '}
                  {person.email === undefined ? null : <Email address={person.email} />}
                </span>
              </NavLink>
              {foot}
            </div>
          </div>
        </nav>
      </header>
      <main
        className={isOpen ? `${styles.main} ${styles.away}` : styles.main}
        style={{ transformOrigin: `50% ${String(scrolled)}px` }}
      >
        {children}
      </main>
    </div>
  );
}

/** A long one goes on under itself, from the `@`. */
function Email({ address }: { readonly address: string }) {
  const [name, host] = address.split('@');
  return (
    <span className={styles.email}>
      {name}
      <wbr />@{host}
    </span>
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
      {use(PageTop)}
      <PageProblem>{children}</PageProblem>
    </>
  );
}

/**
 * A page for one thing that takes all the room there is, such as a map. It has
 * a bar at the top, and what is under it fills the window.
 */
export function FullPage({
  title,
  status,
  back,
  actions,
  children,
}: {
  readonly title: string;
  /** Under the title: whether the work is safe, for one. */
  readonly status: ReactNode;
  readonly back: BackTo;
  /** Buttons, and what they have to say. Anything but a button gets a line of its own. */
  readonly actions: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <div className={styles.whole}>
      <title>{`${title} · HOA Hub`}</title>
      <div className={styles.bar}>
        <BackLink {...back} />
        <div className={styles.barName}>
          <h1>{title}</h1>
          {status}
        </div>
        {actions}
      </div>
      {children}
    </div>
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
