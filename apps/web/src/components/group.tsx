import type { ReactNode } from 'react';
import styles from './group.module.css';

interface GroupProps {
  readonly title: string;
  /** `waiting` is for what still needs something, and `closed` for what is over. */
  readonly look?: 'normal' | 'waiting' | 'closed';
  readonly children: ReactNode;
}

/** Things that belong together, such as the lots of one phase, on a sheet with their name at the top. */
export function Group({ title, look = 'normal', children }: GroupProps) {
  return (
    <section className={`${styles.group} ${styles[look]}`}>
      <h2 className={styles.title}>{title}</h2>
      {children}
    </section>
  );
}
