import type { RefObject } from 'react';
import { initialsOf } from '../lib/initials.ts';
import { shortCount } from '../lib/short-count.ts';
import styles from './hoa-bar.module.css';

/** The name plate at a village gate: the initials of an HOA, held by two screws. */
export function Plate({
  name,
  look = 'plain',
}: {
  readonly name: string;
  readonly look?: 'plain' | 'filled' | 'dashed';
}) {
  return (
    <span aria-hidden="true" className={`${styles.plate} ${styles[look]}`}>
      {initialsOf(name)}
    </span>
  );
}

interface HoaBarProps {
  readonly name: string;
  /** What the person is there, such as `Resident · Lot 9`. */
  readonly line: string;
  /** Another HOA they can open, and how many new things wait in all of the others. */
  readonly other: { readonly name: string; readonly newThings: number } | null;
  readonly isOpen: boolean;
  /** Where the keyboard goes back to. */
  readonly button: RefObject<HTMLButtonElement | null>;
  readonly onPress: () => void;
}

/**
 * Which HOA is open, for someone who is in several: a bar over every page on a
 * phone, and the top of the side menu on a wide screen. Pressing it opens the
 * list of their HOAs.
 */
export function HoaBar({ name, line, other, isOpen, button, onPress }: HoaBarProps) {
  const count = other?.newThings ?? 0;
  return (
    <button
      ref={button}
      type="button"
      data-hoa-bar
      aria-haspopup="dialog"
      aria-expanded={isOpen}
      aria-label={[
        `${name}, ${line}. Change HOA`,
        ...(count === 0 ? [] : [`${String(count)} new in your other HOAs`]),
      ].join('. ')}
      className={styles.bar}
      onClick={onPress}
    >
      <Plate name={name} look="filled" />
      <span className={styles.text}>
        <span className={styles.name}>
          {name}
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </span>
        <span className={styles.line}>{line}</span>
      </span>
      {other === null ? null : (
        <span className={styles.other}>
          <Plate name={other.name} />
          {count === 0 ? null : (
            // A new number is a new element, so that it moves when it changes.
            <span key={count} className={styles.count}>
              {shortCount(count)}
            </span>
          )}
        </span>
      )}
    </button>
  );
}
