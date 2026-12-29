import { Row, Rows, Stamp } from '../../components/rows.tsx';
import { wallClock } from '../../lib/dates.ts';
import type { GateLog, LogEntry, LogEvent } from './gate-log-api.ts';
import { dayAndTime, timeOfDay } from './pass-times.ts';
import { typeName } from './pass-words.ts';
import styles from './passes.module.css';
import { REFUSAL_REASONS } from './scans-api.ts';

const EVENTS = { check_in: 'In', check_out: 'Out', refused: 'Refused' };
const STATUSES = {
  in: { kind: 'good', word: 'Inside' },
  out: { kind: 'closed', word: 'Out' },
  no_check_out: { kind: 'problem', word: 'No check-out' },
} as const;

/** One row for each visitor, with what happened at each gate. */
export function GateLogRows({
  log,
  withHoa,
  withGate = true,
}: {
  readonly log: GateLog;
  /** For whoever sees visitors to more than one HOA. */
  readonly withHoa: boolean;
  /** Left out where the page is about one gate. */
  readonly withGate?: boolean;
}) {
  return (
    <Rows label="Gate log">
      {log.items.map((entry) => (
        <LogRow
          key={`${entry.kind}-${String(entry.id)}`}
          entry={entry}
          log={log}
          withHoa={withHoa}
          withGate={withGate}
        />
      ))}
    </Rows>
  );
}

function LogRow({
  entry,
  log,
  withHoa,
  withGate,
}: {
  readonly entry: LogEntry;
  readonly log: GateLog;
  readonly withHoa: boolean;
  readonly withGate: boolean;
}) {
  const { visitorName, people, type, plateNumber, hoaName, lotName, events, reason, note } = entry;
  const others = (people ?? 1) - 1;
  const about = [
    type === null ? null : typeName({ type }),
    withHoa ? `${hoaName}, ${lotName}` : lotName,
    plateNumber === null ? null : `plate ${plateNumber}`,
  ].filter((part) => part !== null);
  const why = REFUSAL_REASONS.find(({ value }) => value === reason)?.label;

  return (
    <Row
      title={others === 0 ? visitorName : `${visitorName} + ${String(others)}`}
      line={about.join(' · ')}
      end={<EntryStamp entry={entry} />}
    >
      {events.map((event) => (
        <p key={`${event.kind} ${event.at}`} className={styles.note}>
          {eventText(event, entry, log, withGate)}
        </p>
      ))}
      {why === undefined ? null : (
        <p className={styles.note}>{note === null ? why : `${why}: ${note}`}</p>
      )}
    </Row>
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

/** `In 2:05 PM · South Gate · Rico Santos`. With the day, when that is another one than the log is about. */
function eventText(
  { kind, gate, at, guard }: LogEvent,
  entry: LogEntry,
  log: GateLog,
  withGate: boolean,
): string {
  const { day, timeZone } = log;
  const isThatDay = wallClock(new Date(at), timeZone).startsWith(day);
  return [
    `${EVENTS[kind]} ${isThatDay ? timeOfDay(at, timeZone) : dayAndTime(at, timeZone)}`,
    ...(withGate ? [gate] : []),
    ...(entry.kind === 'logbook' ? [] : [guard ?? 'Former guard']),
  ].join(' · ');
}
