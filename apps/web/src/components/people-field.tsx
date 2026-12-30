import { useId, useState } from 'react';
import styles from './people-field.module.css';

interface PeopleFieldProps {
  readonly label: string;
  /** The name the backend knows this field by. */
  readonly name: string;
  readonly hint: string;
  readonly initial: number;
  /** Left out, it is 1. */
  readonly least?: number;
  readonly most: number;
  /** Called with the number after each change. */
  readonly onChange?: (people: number) => void;
  readonly error?: string | undefined;
}

/** A small number of people, changed one at a time. At least one. */
export function PeopleField({
  label,
  name,
  hint,
  initial,
  least = 1,
  most,
  onChange,
  error,
}: PeopleFieldProps) {
  const id = useId();
  const [people, setPeople] = useState(initial);
  const step = (by: number) => {
    const next = Math.min(most, Math.max(least, people + by));
    setPeople(next);
    onChange?.(next);
  };
  return (
    <fieldset aria-labelledby={id} aria-describedby={`${id}-hint`} className={styles.field}>
      <div className={styles.text}>
        <p id={id} className={styles.label}>
          {label}
        </p>
        <p id={`${id}-hint`} className={styles.hint}>
          {hint}
        </p>
      </div>
      <Step label="One fewer" path="M6 12h12" isOff={people <= least} onPress={() => step(-1)} />
      <output className={styles.people}>{people}</output>
      <Step
        label="One more"
        path="M6 12h12M12 6v12"
        isOff={people >= most}
        onPress={() => step(1)}
      />
      <input type="hidden" name={name} value={people} />
      {error === undefined ? null : <p className={styles.error}>{error}</p>}
    </fieldset>
  );
}

function Step({
  label,
  path,
  isOff,
  onPress,
}: {
  readonly label: string;
  readonly path: string;
  readonly isOff: boolean;
  readonly onPress: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-disabled={isOff}
      onClick={onPress}
      className={styles.step}
    >
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
        <path d={path} />
      </svg>
    </button>
  );
}
