import { useId } from 'react';
import styles from './text-field.module.css';

interface TextAreaProps {
  readonly label: string;
  /** The name the backend knows this field by. */
  readonly name: string;
  readonly defaultValue?: string;
  /** Called with the text as it is typed, for a field that acts at once. */
  readonly onType?: (text: string) => void;
  readonly maxLength?: number;
  readonly hint?: string;
  readonly error?: string | undefined;
}

/** A few labelled lines to write on. */
export function TextArea({
  label,
  name,
  defaultValue,
  onType,
  maxLength,
  hint,
  error,
}: TextAreaProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [error === undefined ? '' : errorId, hint === undefined ? '' : hintId]
    .join(' ')
    .trim();

  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <textarea
        id={id}
        name={name}
        rows={4}
        defaultValue={defaultValue}
        onChange={(event) => onType?.(event.target.value)}
        maxLength={maxLength}
        aria-invalid={error !== undefined}
        aria-describedby={describedBy === '' ? undefined : describedBy}
        className={`${styles.input} ${styles.area}`}
      />
      {error === undefined ? null : (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      )}
      {hint === undefined ? null : (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      )}
    </div>
  );
}
