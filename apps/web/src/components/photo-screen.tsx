import { type ReactNode, useEffect, useRef } from 'react';
import styles from './photo-screen.module.css';

/**
 * A photo over the whole screen. A `dialog` keeps the keyboard inside, and
 * gives it back to what opened it. Escape and the button at the top close it.
 */
export function PhotoScreen({
  title,
  close,
  onClose,
  children,
}: {
  readonly title: string;
  readonly close: 'Close' | 'Cancel';
  readonly onClose: () => void;
  readonly children: ReactNode;
}) {
  const screen = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = screen.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
    };
  }, []);
  useEffect(() => {
    const dialog = screen.current;
    const cancel = (event: Event) => {
      event.preventDefault();
      onClose();
    };
    // Not for a drawer that this is in.
    const keepEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
      }
    };
    dialog?.addEventListener('cancel', cancel);
    dialog?.addEventListener('keydown', keepEscape);
    return () => {
      dialog?.removeEventListener('cancel', cancel);
      dialog?.removeEventListener('keydown', keepEscape);
    };
  }, [onClose]);

  return (
    <dialog ref={screen} aria-label={title} className={styles.screen}>
      <div className={styles.inside}>
        <div className={styles.top}>
          <button type="button" className={styles.close} onClick={onClose}>
            {close}
          </button>
          <p className={styles.title}>{title}</p>
        </div>
        {children}
      </div>
    </dialog>
  );
}
