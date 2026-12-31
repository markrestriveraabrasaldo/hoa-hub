import { Link } from 'react-router';
import { useSiteIsLive } from '../hooks/use-site.ts';
import styles from './small-print.module.css';

/**
 * The links to the privacy policy and the terms (add-public-pages). They show
 * once a Product Owner has put those pages live. Until then, and when asking
 * for them failed, there is nothing here and the screen works without them.
 */
export function SmallPrint({
  inNewTab = false,
}: {
  /** Where someone is in the middle of a form, or would lose their place. */
  readonly inNewTab?: boolean;
}) {
  const isLive = useSiteIsLive();
  if (!isLive) {
    return null;
  }
  const tab = inNewTab ? { target: '_blank', rel: 'noreferrer' } : {};
  return (
    <nav className={styles.links} aria-label="The small print">
      <Link to="/privacy" {...tab}>
        Privacy policy
      </Link>
      <Link to="/terms" {...tab}>
        Terms
      </Link>
    </nav>
  );
}
