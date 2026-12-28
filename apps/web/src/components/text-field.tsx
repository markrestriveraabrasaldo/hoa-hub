import { useId } from 'react';
import styles from './text-field.module.css';

interface TextFieldProps {
  readonly label: string;
  /** The name the backend knows this field by. */
  readonly name: string;
  readonly type: 'email' | 'password';
  /** Lets the phone and password managers fill it in. */
  readonly autoComplete: 'username' | 'current-password' | 'new-password';
  readonly placeholder?: string;
  readonly hint?: string;
  readonly error?: string | undefined;
}

/** One labelled line to write on, with its hint and its error tied to it (UI-5). */
export function TextField({
  label,
  name,
  type,
  autoComplete,
  placeholder,
  hint,
  error,
}: TextFieldProps) {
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
      <input
        id={id}
        name={name}
        type={type}
        autoComplete={autoComplete}
        placeholder={placeholder}
        aria-invalid={error !== undefined}
        aria-describedby={describedBy === '' ? undefined : describedBy}
        className={styles.input}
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
