import type { ReactNode, RefObject } from 'react';
import styles from './form-part.module.css';

/** All parts of a form in steps, of which one shows. */
export function FormParts({
  ref,
  children,
}: {
  readonly ref: RefObject<HTMLDivElement | null>;
  readonly children: ReactNode;
}) {
  return (
    <div ref={ref} className={styles.parts}>
      {children}
    </div>
  );
}

/** One step. The others stay in the form, so that they are sent and nothing typed is lost. */
export function FormPart({
  label,
  isShown,
  children,
}: {
  readonly label: string | undefined;
  readonly isShown: boolean;
  readonly children: ReactNode;
}) {
  return (
    <section aria-label={label} tabIndex={-1} hidden={!isShown} className={styles.part}>
      {children}
    </section>
  );
}

/** Back, as wide as its word, and the way on, which takes the rest. */
export function StepButtons({ children }: { readonly children: ReactNode }) {
  return <div className={styles.buttons}>{children}</div>;
}

/** The button that was pressed can be gone, so the keyboard goes to the new step. */
export function focusStep(parts: RefObject<HTMLDivElement | null>, step: number): void {
  requestAnimationFrame(() => {
    const part = parts.current?.children[step];
    // Someone quick may be typing in it already.
    if (part instanceof HTMLElement && !part.contains(document.activeElement)) {
      part.focus({ preventScroll: true });
      window.scrollTo({ top: 0 });
    }
  });
}
