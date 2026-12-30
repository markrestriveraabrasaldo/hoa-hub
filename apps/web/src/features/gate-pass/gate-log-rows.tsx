import { Stamp } from '../../components/rows.tsx';
import { Trail } from '../../components/trail.tsx';
import { dayAndTime, wallClock } from '../../lib/dates.ts';
import type { GateLog, LogEntry, LogEvent } from './gate-log-api.ts';
import styles from './gate-log.module.css';
import { timeOfDay } from './pass-times.ts';
import { typeName } from './pass-words.ts';
import stubStyles from './passes.module.css';
import { visitorsOf } from './scan-result.tsx';
import { REFUSAL_REASONS } from './scans-api.ts';

const EVENTS = { check_in: 'In', check_out: 'Out', refused: 'Refused' };
const STATUSES = {
  in: { kind: 'good', word: 'Inside' },
  out: { kind: 'closed', word: 'Out' },
  no_check_out: { kind: 'problem', word: 'No check-out' },
} as const;
/** The parts of a guard's day, in the order they matter at the gate. */
const LOOKS = { check_in: 'open', check_out: 'filled', refused: 'bad' } as const;
const PARTS = [
  { title: 'Still inside', has: ({ status }: LogEntry) => status === 'in' },
  { title: 'Went out', has: ({ status }: LogEntry) => status === 'out' },
  { title: 'No check-out', has: ({ status }: LogEntry) => status === 'no_check_out' },
  { title: 'Sent away', has: ({ kind }: LogEntry) => kind === 'refused' },
  { title: 'From the paper logbook', has: ({ kind }: LogEntry) => kind === 'logbook' },
];

const keyOf = ({ kind, id }: LogEntry): string => `${kind}-${String(id)}`;

/** For an admin: a card for each visitor, with the way they went as a line with a stop at each gate. */
export function VisitCards({
  log,
  withHoa,
}: {
  readonly log: GateLog;
  /** For whoever sees visitors to more than one HOA. */
  readonly withHoa: boolean;
}) {
  return (
    <ul aria-label="Gate log" className={styles.visits}>
      {log.items.map((entry) => (
        <li key={keyOf(entry)} className={styles.visit}>
          <div className={styles.head}>
            <div className={styles.who}>
              <h2 className={styles.name}>{nameOf(entry)}</h2>
              <p className={styles.about}>{aboutOf(entry, withHoa)}</p>
            </div>
            <EntryStamp entry={entry} />
          </div>
          <Trail
            label={`The way of ${entry.visitorName}`}
            stops={entry.events.map((event) => ({
              key: `${event.kind} ${event.at}`,
              title: `${EVENTS[event.kind]} at ${event.gate}`,
              about: entry.kind === 'logbook' ? undefined : guardOf(event),
              at: { time: event.at, text: timeOf(event, log) },
              look: LOOKS[event.kind],
            }))}
          />
          <Why entry={entry} />
        </li>
      ))}
    </ul>
  );
}

/** For a guard: a stub for each visitor of today, those who are still inside first. */
export function VisitStubs({ log }: { readonly log: GateLog }) {
  return PARTS.map(({ title, has }) => ({ title, entries: log.items.filter(has) }))
    .filter(({ entries }) => entries.length > 0)
    .map(({ title, entries }) => (
      <section key={title} className={stubStyles.group}>
        <h2 className={stubStyles.divider}>{title}</h2>
        <ul aria-label={title} className={stubStyles.stubs}>
          {entries.map((entry) => (
            <li key={keyOf(entry)}>
              <Stub entry={entry} log={log} />
            </li>
          ))}
        </ul>
      </section>
    ));
}

function Stub({ entry, log }: { readonly entry: LogEntry; readonly log: GateLog }) {
  const last = entry.events.at(-1);
  return (
    <div className={stubStyles.stub}>
      <span className={stubStyles.when}>
        {last === undefined ? null : (
          <>
            <span>{EVENTS[last.kind]}</span> <b>{timeOf(last, log).replaceAll(' ', '\u00A0')}</b>
          </>
        )}
      </span>{' '}
      <div className={stubStyles.who}>
        <b>{nameOf(entry)}</b> <span>{aboutOf(entry, true)}</span>
        {entry.kind === 'logbook'
          ? null
          : entry.events.map((event) => (
              <span key={`${event.kind} ${event.at}`}>
                {' '}
                {EVENTS[event.kind]} {timeOf(event, log)} · {guardOf(event)}
              </span>
            ))}
        <Why entry={entry} />
      </div>
    </div>
  );
}

function nameOf({ visitorName, people }: LogEntry): string {
  return visitorsOf({ visitorName, people: people ?? 1 });
}

function aboutOf({ type, hoaName, lotName, plateNumber }: LogEntry, withHoa: boolean): string {
  return [
    type === null ? null : typeName({ type }),
    withHoa ? `${hoaName}, ${lotName}` : lotName,
    plateNumber === null ? null : `plate ${plateNumber}`,
  ]
    .filter((part) => part !== null)
    .join(' · ');
}

const guardOf = ({ guard }: LogEvent): string => guard ?? 'Former guard';

/** Why a guard sent them away. */
function Why({ entry: { reason, note } }: { readonly entry: LogEntry }) {
  const why = REFUSAL_REASONS.find(({ value }) => value === reason)?.label;
  return why === undefined ? null : (
    <p className={styles.why}>{note === null ? why : `${why}: ${note}`}</p>
  );
}

function EntryStamp({ entry: { kind, status } }: { readonly entry: LogEntry }) {
  if (kind === 'logbook') {
    return <Stamp kind="waiting">From logbook</Stamp>;
  }
  if (status === null) {
    return <Stamp kind="problem">Refused</Stamp>;
  }
  return <Stamp kind={STATUSES[status].kind}>{STATUSES[status].word}</Stamp>;
}

/** `2:05 PM`. With the day, when that is another one than the log is about. */
function timeOf({ at }: LogEvent, { day, timeZone }: GateLog): string {
  const isThatDay = wallClock(new Date(at), timeZone).startsWith(day);
  return isThatDay ? timeOfDay(at, timeZone) : dayAndTime(at, timeZone);
}
