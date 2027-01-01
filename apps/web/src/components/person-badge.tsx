import { Link, matchPath, useLocation } from 'react-router';
import { initialsOf } from '../lib/initials.ts';
import styles from './person-badge.module.css';
import { TabIcon } from './tab-icon.tsx';

/** Who is signed in. The name comes a moment after the page. */
export interface BadgePerson {
  /** The page about them. */
  readonly to: string;
  readonly name?: string | undefined;
}

/**
 * The initials of who is signed in, at the top right of a phone for every
 * role. Round is a person and square is an HOA. A wide screen has the account
 * in its side menu.
 */
export function PersonBadge({ person }: { readonly person: BadgePerson }) {
  const { pathname } = useLocation();
  return (
    <Link
      to={person.to}
      aria-label="Your account"
      aria-current={matchPath(person.to, pathname) === null ? undefined : 'page'}
      className={styles.badge}
    >
      <span className={styles.face}>
        {person.name === undefined ? <TabIcon name="person" /> : initialsOf(person.name)}
      </span>
    </Link>
  );
}
