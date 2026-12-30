import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { addDays, addMonths, monthDays, wholeDayText } from '../lib/calendar.ts';
import { formatMonth } from '../lib/dates.ts';
import styles from './date-picker.module.css';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const STEPS: Readonly<Record<string, number>> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
  ArrowDown: 7,
};

interface CalendarProps {
  /** Empty until one is picked. */
  readonly picked: string;
  readonly today: string;
  /** The first and the last day that can be picked. Left out, there is no limit on that side. */
  readonly first?: string | undefined;
  readonly last?: string | undefined;
  /** The first and the last of the days that belong together, which are shaded. */
  readonly range?: readonly [string, string] | undefined;
  readonly onPick: (day: string) => void;
}

/** One month, with a button for each day. The arrow keys go from day to day, also into another month. */
export function Calendar({ picked, today, first, last, range, onPick }: CalendarProps) {
  const fits = (day: string) =>
    (first === undefined || day >= first) && (last === undefined || day <= last);
  // Where the keyboard is, and the month of it is what shows.
  const [at, setAt] = useState(() =>
    picked !== '' ? picked : fits(today) ? today : (first ?? last ?? today),
  );
  const [month, setMonth] = useState(at.slice(0, 7));
  const grid = useRef<HTMLDivElement>(null);
  const isMoving = useRef(false);
  useEffect(() => {
    if (isMoving.current) {
      isMoving.current = false;
      grid.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
    }
  });

  const { before, days } = monthDays(month);
  // One day of the month takes the Tab key, so that nobody has to go through all of them.
  const stop = days.includes(at) && fits(at) ? at : days.find(fits);
  const move = (event: KeyboardEvent) => {
    const step = STEPS[event.key];
    if (step === undefined || stop === undefined) {
      return;
    }
    event.preventDefault();
    const next = addDays(stop, step);
    if (fits(next)) {
      isMoving.current = true;
      setAt(next);
      setMonth(next.slice(0, 7));
    }
  };

  return (
    <div className={styles.calendar}>
      <div className={styles.month}>
        <Turn
          label="Month before"
          path="M14 5l-7 7 7 7"
          isOff={first !== undefined && month <= first.slice(0, 7)}
          onPress={() => {
            setMonth(addMonths(month, -1));
          }}
        />
        <p aria-live="polite">{formatMonth(`${month}-01`)}</p>
        <Turn
          label="Month after"
          path="M10 5l7 7-7 7"
          isOff={last !== undefined && month >= last.slice(0, 7)}
          onPress={() => {
            setMonth(addMonths(month, 1));
          }}
        />
      </div>
      <div aria-hidden="true" className={styles.weekdays}>
        {WEEKDAYS.map((name) => (
          <span key={name}>{name}</span>
        ))}
      </div>
      <div ref={grid} className={styles.days}>
        {days.map((day, index) => {
          const isEdge = range !== undefined && range.includes(day);
          const isInside = range !== undefined && day >= range[0] && day <= range[1];
          return (
            <button
              key={day}
              type="button"
              aria-label={wholeDayText(day)}
              aria-pressed={day === picked}
              aria-current={day === today ? 'date' : undefined}
              disabled={!fits(day)}
              tabIndex={day === stop ? 0 : -1}
              className={[styles.day, isInside && styles.between, isEdge && styles.edge]
                .filter(Boolean)
                .join(' ')}
              style={index === 0 ? { gridColumnStart: before + 1 } : undefined}
              onKeyDown={move}
              onClick={() => {
                setAt(day);
                onPick(day);
              }}
            >
              <span>{Number(day.slice(8))}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Turn({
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
