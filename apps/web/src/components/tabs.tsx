import type { ReactNode } from 'react';
import { NavLink } from 'react-router';
import { InFrame } from './in-frame.ts';
import styles from './tabs.module.css';

export interface Tab {
  readonly to: string;
  readonly label: string;
  readonly icon: 'bill' | 'gate' | 'list' | 'map' | 'pass' | 'person';
}

const ICONS = {
  bill: (
    <>
      <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
      <path d="M9 8h6M9 12h6" />
    </>
  ),
  gate: (
    <>
      <path d="M4 21V5M20 21V5M4 9h16M4 16h16" />
      <path d="M9.5 9v7M14.5 9v7" />
    </>
  ),
  list: <path d="M9 6h11M9 12h11M9 18h11M4 6h1M4 12h1M4 18h1" />,
  map: (
    <>
      <path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z" />
      <path d="M9 4v14M15 6v14" />
    </>
  ),
  pass: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <path d="M8 6v12" strokeDasharray="2 2" />
      <path d="M12 10h5M12 14h3" />
    </>
  ),
  person: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
} as const;

interface WithTabsProps {
  /** The line above the name in the side menu, such as `HOA Member`. */
  readonly kicker: string;
  readonly organisation: string;
  readonly tabs: readonly Tab[];
  /** For a page reached by Back, such as a form: a phone leaves the tabs out there. */
  readonly isSubPage?: boolean;
  readonly children: ReactNode;
}

/** The frame of members and guards: tabs under the page on a phone, a side menu on a wide screen. */
export function WithTabs({
  kicker,
  organisation,
  tabs,
  isSubPage = false,
  children,
}: WithTabsProps) {
  return (
    <div className={isSubPage ? `${styles.frame} ${styles.subPage}` : styles.frame}>
      <div className={styles.side}>
        <div className={styles.name}>
          <p className={styles.kicker}>{kicker}</p>
          <p className={styles.organisation}>{organisation}</p>
        </div>
        <nav aria-label="Main" className={styles.tabs}>
          {tabs.map(({ to, label, icon }) => (
            <NavLink key={to} to={to} className={styles.tab}>
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
                {ICONS[icon]}
              </svg>
              {label}
            </NavLink>
          ))}
        </nav>
      </div>
      <div className={styles.page}>
        <InFrame value>{children}</InFrame>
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
  readonly tabs: readonly { readonly to: string; readonly label: string }[];
}) {
  return (
    <nav aria-label={label} className={styles.index}>
      {tabs.map((tab) => (
        <NavLink key={tab.to} to={tab.to} end className={styles.indexTab}>
          {tab.label}
        </NavLink>
      ))}
    </nav>
  );
}
