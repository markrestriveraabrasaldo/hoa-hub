import { useEffect, useId, useRef, useState } from 'react';
import { dayText, localToday } from '../lib/calendar.ts';
import { Button } from './button.tsx';
import { Calendar } from './calendar.tsx';
import { DateButton } from './date-button.tsx';
import styles from './date-picker.module.css';
import { PickerSheet } from './picker-sheet.tsx';

interface DateFieldProps {
  readonly label: string;
  /** The name the backend knows this field by. It gets `2026-12-30`, or nothing. */
  readonly name: string;
  readonly defaultValue?: string;
  /** What an empty field says. */
  readonly empty?: string;
  /** The first and the last day that can be picked. */
  readonly first?: string;
  readonly last?: string;
  /** Pressing a day sends no event of the form, so a form that follows what is typed hears it here. */
  readonly onPick?: (day: string) => void;
  readonly error?: string | undefined;
}

/** One day, picked from a calendar. Pressing a day fills it in and closes the calendar. */
export function DateField({
  label,
  name,
  defaultValue = '',
  empty = 'Pick a day',
  first,
  last,
  onPick,
  error,
}: DateFieldProps) {
  const errorId = useId();
  const [day, setDay] = useState(defaultValue);
  const [isOpen, setIsOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const today = localToday();

  // A form that is emptied after it was sent empties this too.
  useEffect(() => {
    const form = opener.current?.form;
    const reset = () => {
      setDay(defaultValue);
    };
    form?.addEventListener('reset', reset);
    return () => {
      form?.removeEventListener('reset', reset);
    };
  }, [defaultValue]);

  const close = () => {
    setIsOpen(false);
  };
  return (
    <div className={styles.field}>
      <DateButton
        ref={opener}
        label={label}
        lines={day === '' ? [] : [dayText(day, today)]}
        empty={empty}
        errorId={error === undefined ? undefined : errorId}
        onPress={() => {
          setIsOpen(true);
        }}
      />
      <input type="hidden" name={name} value={day} />
      {error === undefined ? null : (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      )}
      {isOpen ? (
        <PickerSheet label={label} by={opener} onClose={close}>
          <Calendar
            picked={day}
            today={today}
            first={first}
            last={last}
            onPick={(next) => {
              setDay(next);
              onPick?.(next);
              close();
            }}
          />
          <Button kind="secondary" onPress={close}>
            Close
          </Button>
        </PickerSheet>
      ) : null}
    </div>
  );
}
