import type { ReactNode } from 'react';
import { matchPath, NavLink, useLocation } from 'react-router';
import { InFrame } from './in-frame.ts';
import { PagePerson } from './page-person.ts';
import { type BadgePerson, PersonBadge } from './person-badge.tsx';
import { type IconName, TabIcon } from './tab-icon.tsx';
import styles from './tabs.module.css';
import { useTabMotion } from './use-tab-motion.ts';

export interface Tab {
  readonly to: string;
  readonly label: string;
  readonly icon: IconName;
  readonly count?: number;
}

interface WithTabsProps {
  /** The line above the name in the side menu, such as `HOA Member`. */
  readonly kicker: string;
  readonly organisation: string;
  /** Stands in for the two lines above, for someone in several HOAs. A phone shows it over the page. */
  readonly bar?: ReactNode;
  readonly tabs: readonly Tab[];
  readonly person: BadgePerson;
  /** For a page reached by Back, such as a form: a phone leaves the tabs out there. */
  readonly isSubPage?: boolean;
  readonly children: ReactNode;
}

/** The frame of members and guards: tabs under the page on a phone, a side menu on a wide screen. */
export function WithTabs({
  kicker,
  organisation,
  bar,
  tabs,
  person,
  isSubPage = false,
  children,
}: WithTabsProps) {
  const { pathname } = useLocation();
  const at = tabs.findIndex(({ to }) => matchPath({ path: to, end: false }, pathname) !== null);
  const motion = useTabMotion({ pathname, pageTab: at, litTab: at, count: tabs.length });
  return (
    <div
      className={[
        styles.frame,
        isSubPage ? styles.subPage : '',
        bar === undefined ? '' : styles.withBar,
      ].join(' ')}
      style={motion}
    >
      <div className={styles.side}>
        {bar === undefined ? (
          <div className={styles.name}>
            <p className={styles.kicker}>{kicker}</p>
            <p className={styles.organisation}>{organisation}</p>
          </div>
        ) : (
          <div className={styles.bar}>
            {bar}
            <PersonBadge person={person} />
          </div>
        )}
        <nav aria-label="Main" className={at < 0 ? styles.tabs : `${styles.tabs} ${styles.lit}`}>
          {tabs.map(({ to, label, icon, count }) => (
            <NavLink key={to} to={to} className={styles.tab}>
              <TabIcon name={icon} />
              {label}
              {count === undefined ? null : <span className={styles.badge}>{count}</span>}
            </NavLink>
          ))}
        </nav>
      </div>
      <div className={styles.page}>
        <PagePerson value={bar === undefined ? <PersonBadge person={person} /> : null}>
          <InFrame value>{children}</InFrame>
        </PagePerson>
      </div>
    </div>
  );
}

/** Two or three parts of one page, like the tabs of a card index. Each has its own address. */
export function IndexTabs({
  label,
  tabs,
}: {
  readonly label: string;
  readonly tabs: readonly {
    readonly to: string;
    readonly label: string;
    /** How many things wait there. None shows nothing. */
    readonly count?: number | undefined;
  }[];
}) {
  return (
    <nav aria-label={label} className={styles.index}>
      {tabs.map((tab) => (
        <NavLink key={tab.to} to={tab.to} end className={styles.indexTab}>
          {tab.label}{' '}
          {tab.count === undefined || tab.count === 0 ? null : (
            <span className={styles.count}>{tab.count}</span>
          )}
        </NavLink>
      ))}
    </nav>
  );
}
