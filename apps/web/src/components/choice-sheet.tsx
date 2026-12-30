import type { RefObject } from 'react';
import { Arrow } from './arrow.tsx';
import { Button } from './button.tsx';
import styles from './choice-sheet.module.css';
import { PickerSheet } from './picker-sheet.tsx';

interface ChoiceSheetProps<T extends string> {
  /** The question. */
  readonly title: string;
  readonly choices: readonly { readonly value: T; readonly label: string }[];
  readonly picked: T | undefined;
  readonly hint?: string;
  /** What opened it. The keyboard goes back there. */
  readonly by: RefObject<HTMLElement | null>;
  readonly onPick: (value: T) => void;
  readonly onClose: () => void;
}

/** One question with a few answers, over the page. Pressing an answer picks it and closes. */
export function ChoiceSheet<T extends string>({
  title,
  choices,
  picked,
  hint,
  by,
  onPick,
  onClose,
}: ChoiceSheetProps<T>) {
  return (
    <PickerSheet label={title} by={by} onClose={onClose}>
      <h2 className={styles.title}>{title}</h2>
      <ul className={styles.choices}>
        {choices.map(({ value, label }) => (
          <li key={value}>
            <button
              type="button"
              aria-pressed={value === picked}
              className={styles.choice}
              onClick={() => {
                onPick(value);
                onClose();
              }}
            >
              {label}
              <Arrow points="on" />
            </button>
          </li>
        ))}
      </ul>
      {hint === undefined ? null : <p className={styles.hint}>{hint}</p>}
      <Button kind="secondary" onPress={onClose}>
        Close
      </Button>
    </PickerSheet>
  );
}
