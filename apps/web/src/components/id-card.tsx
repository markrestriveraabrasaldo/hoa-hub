import type { ReactNode } from 'react';
import { initialsOf } from '../lib/initials.ts';
import styles from './id-card.module.css';

interface IdCardProps {
  readonly name: string;
  /** Under the name, such as a lot or a role. */
  readonly line: string;
  /** Ways to reach them. */
  readonly contact: readonly string[];
  /** For someone who no longer belongs here. */
  readonly isOver?: boolean;
}

/** One person, as the card they would wear. */
export function IdCard({ name, line, contact, isOver = false }: IdCardProps) {
  return (
    <div className={isOver ? `${styles.card} ${styles.over}` : styles.card}>
      <span aria-hidden="true" className={styles.photo}>
        {initialsOf(name)}
      </span>
      <div className={styles.who}>
        <h2 className={styles.name}>{name}</h2>
        <p className={styles.line}>{line}</p>
      </div>
      {contact.length === 0 ? null : (
        <div className={styles.contact}>
          {contact.map((way) => (
            <p key={way}>{way}</p>
          ))}
        </div>
      )}
    </div>
  );
}

/** A person's initials, at the start of their row. */
export function Initials({ name }: { readonly name: string }): ReactNode {
  return (
    <span aria-hidden="true" className={styles.initials}>
      {initialsOf(name)}
    </span>
  );
}
