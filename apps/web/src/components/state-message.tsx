import type { ReactNode } from 'react';
import styles from './state-message.module.css';

/** The round stamp, a title and a line, for a screen that is about one outcome. */
export function StateMessage({
  title,
  children,
}: {
  readonly title: string;
  readonly children: ReactNode;
}) {
  return (
    <div className={styles.state}>
      <span className={styles.stamp}>
        <svg aria-hidden="true" width="44" height="44" viewBox="0 0 24 24">
          <path d="M5 12l5 5 9-10" />
        </svg>
      </span>
      <h2 className={styles.title}>{title}</h2>
      <p className={styles.text}>{children}</p>
    </div>
  );
}
