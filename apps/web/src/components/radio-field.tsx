import { useId } from 'react';
import styles from './radio-field.module.css';

interface RadioFieldProps {
  readonly legend: string;
  readonly name: string;
  readonly choices: readonly { readonly value: string; readonly label: string }[];
  /** `tabs` for two or three short choices side by side, `list` for more. */
  readonly look: 'tabs' | 'list';
  /** The one that is picked. Left out, the form keeps track by itself. */
  readonly picked?: string | undefined;
  readonly onPick?: (value: string) => void;
  readonly error?: string | undefined;
}

/** One choice out of a few that are all in view. */
export function RadioField({
  legend,
  name,
  choices,
  look,
  picked,
  onPick,
  error,
}: RadioFieldProps) {
  const errorId = useId();
  return (
    <fieldset
      className={styles.field}
      aria-invalid={error !== undefined}
      aria-describedby={error === undefined ? undefined : errorId}
    >
      <legend className={styles.legend}>{legend}</legend>
      <div className={styles[look]}>
        {choices.map(({ value, label }) => (
          <label key={value} className={look === 'tabs' ? styles.tab : styles.option}>
            <input
              type="radio"
              name={name}
              value={value}
              {...(onPick === undefined
                ? {}
                : {
                    checked: value === picked,
                    onChange: () => {
                      onPick(value);
                    },
                  })}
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
