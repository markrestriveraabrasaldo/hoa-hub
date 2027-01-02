import { Link } from 'react-router';
import { Arrow } from './arrow.tsx';
import styles from './back-link.module.css';

/** The page that one goes back to. */
export interface BackTo {
  readonly to: string;
  /** How it reads after "Back to", such as `all HOAs`. */
  readonly name: string;
}

/** The way back, above the title of a page. It says where it goes, so nobody has to try. */
export function BackLink({ to, name }: BackTo) {
  return (
    <Link to={to} className={styles.back}>
      <span className={styles.face}>
        <Arrow points="back" />
        <span>
          Back <span data-rest="">to {name}</span>
        </span>
      </span>
    </Link>
  );
}
