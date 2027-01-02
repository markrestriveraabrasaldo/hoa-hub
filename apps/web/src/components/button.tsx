import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Arrow } from './arrow.tsx';
import styles from './button.module.css';

interface ButtonProps {
  readonly kind?: 'main' | 'secondary' | 'destructive' | 'quiet';
  /** Left out, the button submits the form it is in. */
  /** Gets the button, so that the keyboard can go back to it. */
  readonly onPress?: (button: HTMLButtonElement) => void;
  /** What a screen reader says, when the words on the button do not say enough on their own. */
  readonly label?: string;
  /** While true a second press does nothing (WEB-9). It stays focusable, so the keyboard does not lose its place. */
  readonly busy?: boolean;
  /** Something has to be done first. The words on the button say what. It stays focusable too. */
  readonly isOff?: boolean;
  readonly children: ReactNode;
}

export function Button({
  kind = 'main',
  onPress,
  label,
  busy = false,
  isOff = false,
  children,
}: ButtonProps) {
  return (
    <button
      type={onPress === undefined ? 'submit' : 'button'}
      className={`${styles.button} ${styles[isOff ? 'off' : kind]}`}
      aria-label={label}
      aria-disabled={busy || isOff}
      onClick={(event) => {
        if (busy || isOff) {
          event.preventDefault();
          return;
        }
        onPress?.(event.currentTarget);
      }}
    >
      <span className={styles.face}>
        {busy ? <span aria-hidden="true" className={styles.busy} /> : null}
        {children}
      </span>
    </button>
  );
}

/**
 * A link that looks like a button. The secondary one has an arrow, which says
 * that it leads to another page and changes nothing.
 */
export function ButtonLink({
  to,
  kind = 'main',
  inNewTab = false,
  icon,
  onPress,
  children,
}: {
  readonly to: string;
  readonly kind?: 'main' | 'secondary';
  readonly inNewTab?: boolean;
  /** Before the words. */
  readonly icon?: ReactNode;
  /** What to keep in mind on the way there. */
  readonly onPress?: () => void;
  readonly children: string;
}) {
  return (
    <Link
      to={to}
      {...(onPress === undefined ? {} : { onClick: onPress })}
      className={`${styles.button} ${styles[kind]}`}
      {...(inNewTab ? { target: '_blank', rel: 'noreferrer' } : {})}
    >
      <span className={styles.face}>
        {icon}
        {children}
        {kind === 'secondary' ? <Arrow points="on" /> : null}
      </span>
    </Link>
  );
}
