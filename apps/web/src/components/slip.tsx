import type { ReactNode } from 'react';
import styles from './slip.module.css';

/** A yellow paper slip with something good to know. */
export function Note({ children }: { readonly children: ReactNode }) {
  return (
    <p className={`${styles.slip} ${styles.note}`}>
      <b>Note.</b> {children}
    </p>
  );
}

/** A red-edged slip for something that went wrong. Screen readers say it as soon as it appears. */
export function Warning({
  word = 'Check',
  children,
}: {
  /** The first word, which says what kind of problem it is. */
  readonly word?: string;
  readonly children: ReactNode;
}) {
  return (
    <p role="alert" className={`${styles.slip} ${styles.warning}`}>
      <b>{word}.</b> {children}
    </p>
  );
}

/** A green-edged slip for something that worked. Screen readers say it when it appears. */
export function Confirmation({ children }: { readonly children: ReactNode }) {
  return (
    <output className={`${styles.slip} ${styles.done}`}>
      <b>Done.</b> {children}
    </output>
  );
}
