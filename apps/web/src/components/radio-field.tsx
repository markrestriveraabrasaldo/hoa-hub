import { type ReactNode, useId } from 'react';
import styles from './radio-field.module.css';
import { type IconName, TabIcon } from './tab-icon.tsx';

interface RadioFieldProps {
  readonly legend: string;
  readonly name: string;
  readonly choices: readonly {
    readonly value: string;
    readonly label: string;
    /** More about the choice, under its label. Only in a `list`, and on a tile that takes the whole width. */
    readonly line?: string;
    /** Before the label. Only on `tiles`. */
    readonly icon?: IconName;
    /** Above the label. Only on `pictures`. */
    readonly picture?: ReactNode;
  }[];
  /** `tabs` for two or three short choices side by side, `tiles` for a few that have an icon, `pictures` for three that a small drawing explains, `chips` for a few of different lengths, `list` for many or long ones. */
  readonly look: 'tabs' | 'tiles' | 'pictures' | 'chips' | 'list';
  /** The one that is picked. Left out, the form keeps track by itself. */
  readonly picked?: string | undefined;
  /** The one that is picked at first, when the form keeps track. */
  readonly initial?: string;
  readonly onPick?: (value: string) => void;
  readonly error?: string | undefined;
}

const OPTIONS = {
  tabs: 'tab',
  tiles: 'tile',
  pictures: 'picture',
  chips: 'chip',
  list: 'option',
} as const;

/** One choice out of a few that are all in view. */
export function RadioField({
  legend,
  name,
  choices,
  look,
  picked,
  initial,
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
        {choices.map(({ value, label, line, icon, picture }) => (
          <label
            key={value}
            className={[
              styles[OPTIONS[look]],
              line !== undefined && look === 'tiles' && styles.wide,
            ]
              .filter(Boolean)
              .join(' ')}
          >
            <input
              type="radio"
              name={name}
              value={value}
              {...(onPick === undefined
                ? { defaultChecked: value === initial }
                : {
                    checked: value === picked,
                    onChange: () => {
                      onPick(value);
                    },
                  })}
            />
            {icon === undefined ? null : <TabIcon name={icon} />}
            {picture}
            <span>
              {label}
              {line === undefined ? null : <span className={styles.line}>{line}</span>}
            </span>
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
