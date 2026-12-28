import { useId } from 'react';
import styles from './radio-field.module.css';

interface CheckListProps {
  readonly legend: string;
  readonly name: string;
  readonly choices: readonly {
    readonly value: string;
    readonly label: string;
    /** Ticked, and it stays so. The form does not hold it. */
    readonly isFixed?: boolean;
  }[];
  /** The ones that are ticked at first. The form keeps track from there. */
  readonly initial?: readonly string[];
  readonly error?: string | undefined;
}

/** Any number of choices out of a list that is all in view. A form holds each ticked one under `name`. */
export function CheckList({ legend, name, choices, initial = [], error }: CheckListProps) {
  const errorId = useId();
  return (
    <fieldset
      className={styles.field}
      aria-invalid={error !== undefined}
      aria-describedby={error === undefined ? undefined : errorId}
    >
      <legend className={styles.legend}>{legend}</legend>
      <div className={styles.list}>
        {choices.map(({ value, label, isFixed = false }) => (
          <label key={value} className={styles.option}>
            <input
              type="checkbox"
              name={name}
              value={value}
              defaultChecked={isFixed || initial.includes(value)}
              disabled={isFixed}
            />
            <span>{label}</span>
          </label>
        ))}
      </div>
      {error === undefined ? null : (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      )}
    </fieldset>
  );
}
