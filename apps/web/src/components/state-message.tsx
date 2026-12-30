import type { ReactNode } from 'react';
import styles from './state-message.module.css';

const STAMPS = {
  done: 'M5 12l5 5 9-10',
  waiting: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 7v5l3 2',
  refused: 'M6 6l12 12M18 6l-12 12',
  lost: 'M12 21s7-6.5 7-11a7 7 0 0 0-14 0c0 4.5 7 11 7 11zM9.7 8a2.4 2.4 0 1 1 3.3 2.2c-.7.3-1 .8-1 1.5M12 14.3v.1',
  broken: 'M12 4L2.5 20h19zM12 10v5M12 17.5v.1',
  offline: 'M2 8.5a15 15 0 0 1 20 0M5 12a10 10 0 0 1 14 0M8.5 15.5a5 5 0 0 1 7 0M3 3l18 18',
};

/** The round stamp, a title and a line, for a screen that is about one outcome. */
export function StateMessage({
  kind = 'done',
  title,
  isPage = false,
  children,
}: {
  readonly kind?: keyof typeof STAMPS;
  readonly title: string;
  /** The whole page is about it, so its title is the page's. */
  readonly isPage?: boolean;
  readonly children: ReactNode;
}) {
  const Title = isPage ? 'h1' : 'h2';
  return (
    <div className={styles.state}>
      <span className={`${styles.stamp} ${styles[kind]}`}>
        <svg aria-hidden="true" width="44" height="44" viewBox="0 0 24 24">
          <path d={STAMPS[kind]} />
        </svg>
      </span>
      <Title className={styles.title}>{title}</Title>
      <p className={styles.text}>{children}</p>
    </div>
  );
}
