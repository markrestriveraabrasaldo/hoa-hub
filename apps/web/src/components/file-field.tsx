import { useId } from 'react';
import styles from './file-field.module.css';

export interface FileFieldProps {
  readonly label: string;
  /** The kinds of file the phone offers, such as `image/png,application/pdf`. */
  readonly accept: string;
  readonly hint: string;
  /** The form keeps the file, and sends it itself. */
  readonly picked: File | undefined;
  readonly onPick: (file: File | undefined) => void;
  readonly error?: string | undefined;
}

/** A dashed box to put one file in. It shows the name of the file that is picked. */
export function FileField({ label, accept, hint, picked, onPick, error }: FileFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;

  return (
    <div>
      <div className={styles.box}>
        <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24">
          <path d="M12 16V4M7 9l5-5 5 5" />
          <path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
        </svg>
        <label htmlFor={id} className={styles.label}>
          {label}
        </label>
        <output className={styles.hint}>{picked?.name}</output>
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
        <input
          id={id}
          type="file"
          accept={accept}
          aria-invalid={error !== undefined}
          aria-describedby={error === undefined ? hintId : `${errorId} ${hintId}`}
          className={styles.input}
          onChange={({ target }) => {
            const file = target.files?.[0];
            // The same file can be picked again, such as after canceling the crop.
            target.value = '';
            onPick(file);
          }}
        />
      </div>
      {error === undefined ? null : (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}
