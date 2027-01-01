import { type ReactNode, type RefObject, useEffect, useRef } from 'react';
import styles from './date-picker.module.css';

const GAP = 6;

interface PickerSheetProps {
  readonly label: string;
  /** What opened it. On a wide screen the sheet is right under it. */
  readonly by: RefObject<HTMLElement | null>;
  /** On the color of the page, for cards that lie on it. It has a handle. */
  readonly isPaper?: boolean;
  readonly onClose: () => void;
  readonly children: ReactNode;
}

/**
 * What is picked from, over everything else: from below on a phone, and under the
 * field on a wide screen. A `dialog` keeps the keyboard inside and closes on Escape.
 */
export function PickerSheet({ label, by, isPaper = false, onClose, children }: PickerSheetProps) {
  const sheet = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = sheet.current;
    const opener = by.current;
    if (dialog === null) {
      return undefined;
    }
    dialog.showModal();
    if (opener !== null && window.matchMedia('(min-width: 760px)').matches) {
      placeUnder(dialog, opener);
    }
    return () => {
      dialog.close();
      // Only now, because an open dialog keeps the keyboard inside.
      opener?.focus({ preventScroll: true });
    };
  }, [by]);

  // It grows, such as with the time of a day that was just picked.
  useEffect(() => {
    const dialog = sheet.current;
    if (dialog === null || !window.matchMedia('(min-width: 760px)').matches) {
      return undefined;
    }
    const observer = new ResizeObserver(() => {
      keepInView(dialog);
    });
    observer.observe(dialog);
    return () => {
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    const dialog = sheet.current;
    const cancel = (event: Event) => {
      event.preventDefault();
      onClose();
    };
    // The press beside the sheet is on the dialog itself. Escape does the same.
    const press = (event: MouseEvent) => {
      if (event.target === dialog) {
        onClose();
      }
    };
    // Not for a drawer that this is in.
    const keepEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
      }
    };
    dialog?.addEventListener('cancel', cancel);
    dialog?.addEventListener('click', press);
    dialog?.addEventListener('keydown', keepEscape);
    return () => {
      dialog?.removeEventListener('cancel', cancel);
      dialog?.removeEventListener('click', press);
      dialog?.removeEventListener('keydown', keepEscape);
    };
  }, [onClose]);

  return (
    <dialog
      ref={sheet}
      aria-label={label}
      className={isPaper ? `${styles.sheet} ${styles.paper}` : styles.sheet}
    >
      <div className={styles.inside}>{children}</div>
    </dialog>
  );
}

/** Under the opener, or over it when there is more room there. It moves with the page. */
function placeUnder(dialog: HTMLElement, opener: HTMLElement): void {
  const { top, bottom, left } = opener.getBoundingClientRect();
  const { offsetWidth: width, offsetHeight: height } = dialog;
  const fitsUnder = bottom + GAP + height <= window.innerHeight;
  const fitsOver = top - GAP - height >= 0;
  const y = fitsUnder
    ? bottom + GAP
    : fitsOver
      ? top - GAP - height
      : Math.max(GAP, window.innerHeight - height - GAP);
  dialog.style.top = `${String(y + window.scrollY)}px`;
  dialog.style.left = `${String(Math.max(GAP, Math.min(left, window.innerWidth - width - GAP)))}px`;
}

/** Up, as far as its last button needs. */
function keepInView(dialog: HTMLElement): void {
  const { top, bottom } = dialog.getBoundingClientRect();
  const under = bottom + GAP - window.innerHeight;
  if (under > 0 && top > GAP) {
    dialog.style.top = `${String(Math.max(GAP, top - under) + window.scrollY)}px`;
  }
}
