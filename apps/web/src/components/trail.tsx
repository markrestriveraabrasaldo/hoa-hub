import type { ReactNode } from 'react';
import styles from './trail.module.css';

export interface Stop {
  readonly key: string;
  readonly title: string;
  readonly about?: string | undefined;
  /** Left out for something that has not happened, or has no moment of its own. */
  readonly at?: { readonly time: string; readonly text: ReactNode };
  /** `ahead` has yet to happen. */
  readonly look: 'open' | 'filled' | 'bad' | 'ahead';
  /** More about it, under the words. */
  readonly children?: ReactNode;
}

/** What happened one after another, such as the way of a visitor through the gates. */
export function Trail({
  label,
  stops,
  isTall = false,
}: {
  readonly label: string;
  readonly stops: readonly Stop[];
  /** For stops with more than a line about each. */
  readonly isTall?: boolean;
}) {
  return (
    <ol aria-label={label} className={isTall ? `${styles.trail} ${styles.tall}` : styles.trail}>
      {stops.map(({ key, title, about, at, look, children }) => (
        <li key={key} className={styles[look]}>
          <span className={styles.what}>
            <b>{title}</b>
            {about === undefined ? null : <small className={styles.about}> {about}</small>}
            {children}
          </span>{' '}
          {at === undefined ? null : <time dateTime={at.time}>{at.text}</time>}
        </li>
      ))}
    </ol>
  );
}
