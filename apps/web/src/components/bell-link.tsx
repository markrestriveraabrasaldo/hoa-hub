import { Link } from 'react-router';
import { useNewNews } from '../hooks/use-new-news.ts';
import { shortCount } from '../lib/short-count.ts';
import styles from './screen.module.css';

/** Opens the notifications of a member, from the top bar of the pages under the tabs. */
export function BellLink() {
  const count = useNewNews();
  return (
    <Link
      to="/notifications"
      aria-label={count === 0 ? 'Notifications' : `Notifications, ${String(count)} new`}
      className={styles.bell}
    >
      <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24">
        <path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z" />
        <path d="M10 20a2 2 0 0 0 4 0" />
      </svg>
      {count === 0 ? null : (
        // A new number is a new element, so that it moves when it changes.
        <span key={count} className={styles.count}>
          {shortCount(count)}
        </span>
      )}
    </Link>
  );
}
