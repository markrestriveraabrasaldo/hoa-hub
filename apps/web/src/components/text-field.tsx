import { useId, useState } from 'react';
import styles from './text-field.module.css';

interface TextFieldProps {
  readonly label: string;
  /** The name the backend knows this field by. */
  readonly name: string;
  /** `amount` is money and `count` a whole number, both typed on a number keyboard. */
  readonly type:
    | 'email'
    | 'password'
    | 'text'
    | 'search'
    | 'tel'
    | 'date'
    | 'datetime-local'
    | 'amount'
    | 'count';
  /** Lets the phone and password managers fill it in. */
  readonly autoComplete: 'username' | 'current-password' | 'new-password' | 'name' | 'tel' | 'off';
  readonly defaultValue?: string;
  /** Called with the text as it is typed, for a field that acts at once, such as a search. */
  readonly onType?: (text: string) => void;
  readonly maxLength?: number;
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
  defaultValue,
  onType,
  maxLength,
  placeholder,
  hint,
  error,
}: TextFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  // The browser draws `mm/dd/yyyy` in an empty date, which is an example too.
  const isDate = type === 'date' || type === 'datetime-local';
  const [isEmpty, setIsEmpty] = useState((defaultValue ?? '') === '');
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
        type={type === 'amount' || type === 'count' ? 'text' : type}
        inputMode={type === 'amount' ? 'decimal' : type === 'count' ? 'numeric' : undefined}
        autoComplete={autoComplete}
        defaultValue={defaultValue}
        onChange={(event) => {
          setIsEmpty(event.target.value === '');
          onType?.(event.target.value);
        }}
        maxLength={maxLength}
        placeholder={placeholder}
        aria-invalid={error !== undefined}
        aria-describedby={describedBy === '' ? undefined : describedBy}
        className={isDate && isEmpty ? `${styles.input} ${styles.empty}` : styles.input}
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
