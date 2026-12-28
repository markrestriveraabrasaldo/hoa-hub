import type { ReactNode } from 'react';
import styles from './button.module.css';

interface ButtonProps {
  readonly kind?: 'main' | 'secondary' | 'destructive';
  /** Left out, the button submits the form it is in. */
  readonly onPress?: () => void;
  /** What a screen reader says, when the words on the button do not say enough on their own. */
  readonly label?: string;
  /** While true a second press does nothing (WEB-9). It stays focusable, so the keyboard does not lose its place. */
  readonly busy?: boolean;
  readonly children: ReactNode;
}

export function Button({ kind = 'main', onPress, label, busy = false, children }: ButtonProps) {
  return (
    <button
      type={onPress === undefined ? 'submit' : 'button'}
      className={`${styles.button} ${styles[kind]}`}
      aria-label={label}
      aria-disabled={busy}
      onClick={(event) => {
        if (busy) {
          event.preventDefault();
          return;
        }
        onPress?.();
      }}
    >
      {children}
    </button>
  );
}
