import { Fragment, type Ref, useId } from 'react';
import styles from './date-picker.module.css';

interface DateButtonProps {
  readonly label: string;
  /** What is picked, such as the day and the time under it. */
  readonly lines: readonly string[];
  /** What it says when nothing is picked. */
  readonly empty: string;
  readonly errorId?: string | undefined;
  readonly onPress: () => void;
  readonly ref?: Ref<HTMLButtonElement>;
}

/** The label and the line of a date, in the look of the other fields, with a calendar at the end. */
export function DateButton({ label, lines, empty, errorId, onPress, ref }: DateButtonProps) {
  const id = useId();
  const shown = lines.length === 0 ? empty.split('\n') : lines;
  return (
    <>
      <span id={`${id}-label`} className={styles.label}>
        {label}
      </span>
      <button
        ref={ref}
        type="button"
        aria-labelledby={`${id}-label ${id}-value`}
        aria-haspopup="dialog"
        // A button has no `aria-invalid`. The message is its description.
        data-invalid={errorId !== undefined}
        aria-describedby={errorId}
        className={lines.length === 0 ? `${styles.input} ${styles.empty}` : styles.input}
        onClick={onPress}
      >
        <span id={`${id}-value`} className={styles.value}>
          {shown.map((line) => (
            <Fragment key={line}>
              <span>{line}</span>{' '}
            </Fragment>
          ))}
        </span>
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24">
          <path d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5" />
        </svg>
      </button>
    </>
  );
}
