import { useId } from 'react';
import styles from './text-field.module.css';

interface ChoiceFieldProps {
  readonly label: string;
  readonly name: string;
  readonly choices: readonly { readonly value: string; readonly label: string }[];
  /** The one that is picked at first. Left out, it is the first one. */
  readonly initial?: string;
  /** Called with a new choice, for a field that acts at once. */
  readonly onPick?: (value: string) => void;
  readonly error?: string | undefined;
}

/** One choice from a short list, drawn like a text field. */
export function ChoiceField({ label, name, choices, initial, onPick, error }: ChoiceFieldProps) {
  const id = useId();
  const errorId = `${id}-error`;

  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <select
        id={id}
        name={name}
        defaultValue={initial}
        onChange={(event) => onPick?.(event.target.value)}
        aria-invalid={error !== undefined}
        aria-describedby={error === undefined ? undefined : errorId}
        className={styles.input}
      >
        {choices.map((choice) => (
          <option
            key={choice.value}
            value={choice.value}
            className={choice.value === '' ? `${styles.choice} ${styles.none}` : styles.choice}
          >
            {choice.label}
          </option>
        ))}
      </select>
      {error === undefined ? null : (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}
