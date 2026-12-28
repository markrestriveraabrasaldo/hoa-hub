import { useId } from 'react';
import styles from './text-field.module.css';

interface TextAreaProps {
  readonly label: string;
  /** The name the backend knows this field by. */
  readonly name: string;
  readonly defaultValue?: string;
  readonly hint?: string;
  readonly error?: string | undefined;
}

/** A few labelled lines to write on. */
export function TextArea({ label, name, defaultValue, hint, error }: TextAreaProps) {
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
