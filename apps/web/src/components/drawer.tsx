import { type ReactNode, useEffect } from 'react';
import { Button } from './button.tsx';
import styles from './drawer.module.css';

interface DrawerProps {
  /** What is open. Opening something else moves the keyboard to it too. */
  readonly label: string;
  /** Also puts the keyboard back where the drawer was opened. */
  readonly onClose: () => void;
  readonly children: ReactNode;
}

/** What a press on a row opened: over the page from below on a phone, and a card beside the list on a wide screen. */
export function Drawer({ label, onClose, children }: DrawerProps) {
  useEffect(() => {
    const closeOnEscape = ({ key }: KeyboardEvent) => {
      if (key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [onClose]);

  return (
    <>
      {/* Takes the press beside the drawer. Close does the same for a screen reader. */}
      <div aria-hidden="true" className={styles.shade} onClick={onClose} />
      <div className={styles.drawer}>
        <section
          key={label}
          ref={focusIt}
          aria-label={label}
          tabIndex={-1}
          className={styles.inside}
        >
          {children}
          <div className={styles.close}>
            <Button kind="secondary" onPress={onClose}>
              Close
            </Button>
          </div>
        </section>
      </div>
    </>
  );
}

function focusIt(element: HTMLElement | null): void {
  element?.focus({ preventScroll: true });
}

/** A list with a place beside it for what is open. `beside` is a `Drawer`, or a hint when nothing is open. */
export function WithDrawer({
  beside,
  children,
}: {
  readonly beside: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <div className={styles.both}>
      <div className={styles.list}>{children}</div>
      <div className={styles.beside}>{beside}</div>
    </div>
  );
}

/** What to press, in the place where it opens. A phone has no such place. */
export function DrawerHint({ children }: { readonly children: string }) {
  return <p className={styles.hint}>{children}</p>;
}
