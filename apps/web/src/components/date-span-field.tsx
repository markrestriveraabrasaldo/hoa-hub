import { useId, useRef, useState } from 'react';
import { addDays, clockText, dayText, fitEnd, moveTime, type Span } from '../lib/calendar.ts';
import { Button } from './button.tsx';
import { Calendar } from './calendar.tsx';
import { DateButton } from './date-button.tsx';
import styles from './date-picker.module.css';
import { PickerSheet } from './picker-sheet.tsx';

const STEP = 30;
/** How long after the start a new end is, in minutes. */
const VISIT = 120;

interface Side {
  readonly label: string;
  /** The name the backend knows it by. It gets `2026-12-30T14:00`, or nothing. */
  readonly name: string;
  readonly error?: string | undefined;
}

interface DateSpanFieldProps {
  readonly start: Side;
  readonly end: Side;
  readonly value: Span;
  readonly onChange: (value: Span) => void;
  readonly today: string;
  /** The time a new start gets, such as `14:00`. */
  readonly startTime: string;
  /** The first and the last day that can be picked. */
  readonly first?: string;
  readonly last?: string;
  /** How many days after the start it can end. */
  readonly days: number;
  /** For an end that nobody knows: the button that says so, and what the field says then. */
  readonly noEnd?: { readonly button: string; readonly shown: string };
}

/** When something starts and when it ends, picked one after the other from one calendar. */
export function DateSpanField({
  start,
  end,
  value,
  onChange,
  today,
  startTime,
  first,
  last,
  days,
  noEnd,
}: DateSpanFieldProps) {
  const id = useId();
  const [open, setOpen] = useState<'start' | 'end' | null>(null);
  const [isEndless, setIsEndless] = useState(false);
  const startButton = useRef<HTMLButtonElement>(null);
  const endButton = useRef<HTMLButtonElement>(null);
  /** The field that was pressed. The sheet stays there on the way from the start to the end. */
  const [by, setBy] = useState<'start' | 'end'>('start');
  const opener = by === 'start' ? startButton : endButton;

  const close = () => {
    setOpen(null);
  };
  const show = (side: 'start' | 'end') => {
    // Without a start, no day is right for the end.
    setOpen(value.start === '' ? 'start' : side);
    setBy(side);
  };
  const set = (next: Span) => {
    if (next.end !== '') {
      setIsEndless(false);
    }
    onChange(fitEnd(next, days));
  };

  const linesOf = (moment: string) =>
    moment === '' ? [] : [dayText(moment.slice(0, 10), today), clockText(moment.slice(11))];
  const endLines = value.end === '' && isEndless && noEnd !== undefined ? [noEnd.shown] : [];
  const isBackwards = value.start !== '' && value.end !== '' && value.end <= value.start;
  const now = open === 'end' ? value.end : value.start;
  const startDay = value.start.slice(0, 10);
  const lastEnd = startDay === '' ? last : earliest(addDays(startDay, days), last);

  return (
    <div className={styles.span}>
      {[
        { side: 'start' as const, about: start, moment: value.start, ref: startButton },
        { side: 'end' as const, about: end, moment: value.end, ref: endButton },
      ].map(({ side, about, moment, ref }) => (
        <div key={side} className={styles.field}>
          <DateButton
            ref={ref}
            label={about.label}
            lines={side === 'end' && endLines.length > 0 ? endLines : linesOf(moment)}
            empty={'Pick a day\nand time'}
            errorId={about.error === undefined ? undefined : `${id}-${side}`}
            onPress={() => {
              show(side);
            }}
          />
          <input type="hidden" name={about.name} value={moment} />
          {about.error === undefined ? null : (
            <p id={`${id}-${side}`} className={styles.error}>
              {about.error}
            </p>
          )}
        </div>
      ))}
      {open === null ? null : (
        <PickerSheet label={`${start.label} and ${end.label}`} by={opener} onClose={close}>
          <div className={styles.sides}>
            {(['start', 'end'] as const).map((side) => {
              const [day, time] = linesOf(value[side]);
              return (
                <button
                  key={side}
                  type="button"
                  aria-pressed={open === side}
                  disabled={side === 'end' && value.start === ''}
                  className={styles.side}
                  onClick={() => {
                    setOpen(side);
                  }}
                >
                  <span>{side === 'start' ? start.label : end.label}</span>{' '}
                  <b>{day ?? 'Not set'}</b> <span className={styles.time}>{time ?? '\u00A0'}</span>
                </button>
              );
            })}
          </div>
          <Calendar
            key={open}
            picked={now.slice(0, 10)}
            today={today}
            first={open === 'start' ? first : startDay}
            last={open === 'start' ? last : lastEnd}
            range={
              value.start !== '' && value.end !== '' && startDay !== value.end.slice(0, 10)
                ? [startDay, value.end.slice(0, 10)]
                : undefined
            }
            onPick={(day) => {
              const time =
                now === ''
                  ? open === 'start'
                    ? startTime
                    : moveTime(value.start.slice(11), VISIT)
                  : now.slice(11);
              set({ ...value, [open]: `${day}T${time}` });
            }}
          />
          {now === '' ? null : (
            <TimeRow
              time={now.slice(11)}
              onChange={(time) => {
                set({ ...value, [open]: `${now.slice(0, 10)}T${time}` });
              }}
            />
          )}
          {isBackwards ? (
            <p role="alert" className={styles.error}>
              {`${end.label} has to be after ${start.label.toLowerCase()}.`}
            </p>
          ) : null}
          {open === 'end' && noEnd !== undefined ? (
            <Button
              kind="secondary"
              onPress={() => {
                onChange({ ...value, end: '' });
                setIsEndless(true);
                close();
              }}
            >
              {noEnd.button}
            </Button>
          ) : null}
          {open === 'start' ? (
            <Button
              isOff={value.start === ''}
              onPress={() => {
                setOpen('end');
              }}
            >
              {value.start === '' ? 'Pick a day' : `Next: ${end.label.toLowerCase()}`}
            </Button>
          ) : (
            <Button isOff={value.end === '' || isBackwards} onPress={close}>
              {value.end === '' ? 'Pick a day' : 'Done'}
            </Button>
          )}
        </PickerSheet>
      )}
    </div>
  );
}

function earliest(day: string, other: string | undefined): string {
  return other !== undefined && other < day ? other : day;
}

function TimeRow({
  time,
  onChange,
}: {
  readonly time: string;
  readonly onChange: (time: string) => void;
}) {
  const id = useId();
  return (
    <div className={styles.clock}>
      <label htmlFor={id} className={styles.label}>
        Time
      </label>
      <button
        type="button"
        aria-label="30 minutes earlier"
        className={styles.step}
        onClick={() => {
          onChange(moveTime(time, -STEP));
        }}
      >
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
          <path d="M6 12h12" />
        </svg>
      </button>
      <input
        id={id}
        type="time"
        required
        value={time}
        className={styles.input}
        onChange={({ target }) => {
          // Empty while one part of it is typed.
          if (target.value !== '') {
            onChange(target.value);
          }
        }}
        onKeyDown={(event) => {
          // It would send the form that the field is in.
          if (event.key === 'Enter') {
            event.preventDefault();
          }
        }}
      />
      <button
        type="button"
        aria-label="30 minutes later"
        className={styles.step}
        onClick={() => {
          onChange(moveTime(time, STEP));
        }}
      >
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
          <path d="M6 12h12M12 6v12" />
        </svg>
      </button>
    </div>
  );
}
