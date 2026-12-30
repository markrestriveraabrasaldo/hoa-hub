import { useRef, useState } from 'react';
import { Button } from '../../components/button.tsx';
import { Calendar } from '../../components/calendar.tsx';
import { PickerSheet } from '../../components/picker-sheet.tsx';
import { addDays, dayText, wholeDayText } from '../../lib/calendar.ts';
import styles from './gate-log.module.css';

const MONTH = new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' });

/** The day a log is about: one back, one on, or any day from the calendar behind the leaf. */
export function DayBar({
  day,
  today,
  line,
  onDay,
}: {
  readonly day: string;
  /** Nothing has happened after it yet. */
  readonly today: string;
  /** Under the name of the day, such as `3 visits`. */
  readonly line: string;
  readonly onDay: (day: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const name = nameOf(day, today);
  const close = () => {
    setIsOpen(false);
  };
  return (
    <div className={styles.day}>
      <Turn
        label="Day before"
        path="M14 5l-7 7 7 7"
        onPress={() => {
          onDay(addDays(day, -1));
        }}
      />
      <button
        ref={opener}
        type="button"
        aria-haspopup="dialog"
        aria-label={`${wholeDayText(day)}, pick another day`}
        className={styles.pick}
        onClick={() => {
          setIsOpen(true);
        }}
      >
        <span className={styles.leaf}>
          <i>{MONTH.format(new Date(day))}</i>
          <b>{Number(day.slice(8))}</b>
        </span>
        <span className={styles.dayName}>
          {name}
          <small>{line}</small>
        </span>
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24">
          <path d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5" />
        </svg>
      </button>
      <Turn
        label="Day after"
        path="M10 5l7 7-7 7"
        isOff={day >= today}
        onPress={() => {
          onDay(addDays(day, 1));
        }}
      />
      {isOpen ? (
        <PickerSheet label="Pick a day" by={opener} onClose={close}>
          <Calendar
            picked={day}
            today={today}
            last={today}
            onPick={(next) => {
              onDay(next);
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

function nameOf(day: string, today: string): string {
  if (day === today) {
    return 'Today';
  }
  return day === addDays(today, -1) ? 'Yesterday' : dayText(day, today);
}

function Turn({
  label,
  path,
  isOff = false,
  onPress,
}: {
  readonly label: string;
  readonly path: string;
  readonly isOff?: boolean;
  readonly onPress: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-disabled={isOff}
      className={styles.turn}
      onClick={() => {
        if (!isOff) {
          onPress();
        }
      }}
    >
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
        <path d={path} />
      </svg>
    </button>
  );
}
