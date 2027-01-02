import { useEffect, useRef } from 'react';
import { NavigationType, useBlocker } from 'react-router';
import { Button } from './button.tsx';
import styles from './leave-question.module.css';

/** The texts in the form that the sheet is in, to see later whether someone changed them. */
function textsAround(sheet: HTMLDialogElement | null): string {
  const form = sheet?.closest('form');
  return form
    ? JSON.stringify([...new FormData(form)].filter(([, value]) => typeof value === 'string'))
    : '';
}

/**
 * Asks before someone leaves a form and loses what they typed. It goes inside
 * the form. The app itself replaces the page, after sending or signing out, and
 * that is never asked about. Nobody is asked who typed nothing.
 */
export function LeaveQuestion({
  what,
  isChanged,
}: {
  /** What is lost, such as `payment`. */
  readonly what: string;
  /** Something was chosen that is no text in the form, such as a photo. */
  readonly isChanged: boolean;
}) {
  const sheet = useRef<HTMLDialogElement>(null);
  const atFirst = useRef('');
  useEffect(() => {
    atFirst.current = textsAround(sheet.current);
  }, []);

  const blocker = useBlocker(
    ({ currentLocation, nextLocation, historyAction }) =>
      historyAction !== NavigationType.Replace &&
      currentLocation.pathname !== nextLocation.pathname &&
      (isChanged || textsAround(sheet.current) !== atFirst.current),
  );
  // The browser asks in its own words when the tab is closed or reloaded (WEB-2).
  useEffect(() => {
    const ask = (event: BeforeUnloadEvent) => {
      if (isChanged || textsAround(sheet.current) !== atFirst.current) {
        event.preventDefault();
      }
    };
    window.addEventListener('beforeunload', ask);
    return () => {
      window.removeEventListener('beforeunload', ask);
    };
  }, [isChanged]);

  const isAsking = blocker.state === 'blocked';
  useEffect(() => {
    const dialog = sheet.current;
    if (!isAsking) {
      return undefined;
    }
    dialog?.showModal();
    return () => {
      dialog?.close();
    };
  }, [isAsking]);
  const { reset } = blocker;
  useEffect(() => {
    const dialog = sheet.current;
    const stay = (event: Event) => {
      event.preventDefault();
      reset?.();
    };
    dialog?.addEventListener('cancel', stay);
    return () => {
      dialog?.removeEventListener('cancel', stay);
    };
  }, [reset]);

  return (
    <dialog ref={sheet} aria-label={`Leave this ${what}?`} className={styles.sheet}>
      <p className={styles.question}>{`Leave this ${what}?`}</p>
      <p className={styles.why}>What you typed is not sent yet. It is gone when you leave.</p>
      <Button
        onPress={() => {
          reset?.();
        }}
      >
        Stay here
      </Button>
      <Button
        kind="destructive"
        onPress={() => {
          blocker.proceed?.();
        }}
      >
        Leave
      </Button>
    </dialog>
  );
}
