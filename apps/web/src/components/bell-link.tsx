import { Link } from 'react-router';
import styles from './screen.module.css';

/** Opens the notifications of a member, from the top bar of the pages under the tabs. */
export function BellLink() {
  return (
    <Link to="/notifications" aria-label="Notifications" className={styles.bell}>
      <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24">
        <path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z" />
        <path d="M10 20a2 2 0 0 0 4 0" />
      </svg>
    </Link>
  );
}
