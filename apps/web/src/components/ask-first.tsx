import type { ReactNode } from 'react';
import styles from './ask-first.module.css';
import { Button } from './button.tsx';

interface AskFirstProps {
  readonly question: string;
  readonly yes: string;
  /** Left out, it is `Cancel`. */
  readonly no?: string;
  readonly busy: boolean;
  /** Left out inside a form, which the button then submits. */
  readonly onYes?: () => void;
  readonly onNo: () => void;
  /** What the answer needs, such as a code. */
  readonly children?: ReactNode;
}

/** Asks before something that cannot be undone, in place of the button that was pressed. */
export function AskFirst({
  question,
  yes,
  no = 'Cancel',
  busy,
  onYes,
  onNo,
  children,
}: AskFirstProps) {
  return (
    <fieldset
      tabIndex={-1}
      // The pressed button is gone, so the keyboard continues from here and the question is read out.
      ref={focusIt}
      className={styles.question}
    >
      <legend>{question}</legend>
      {children}
      <div className={styles.answers}>
        <Button kind="destructive" busy={busy} {...(onYes === undefined ? {} : { onPress: onYes })}>
          {yes}
        </Button>
        <Button kind="secondary" onPress={onNo}>
          {no}
        </Button>
      </div>
    </fieldset>
  );
}

function focusIt(element: HTMLElement | null): void {
  element?.focus();
}
