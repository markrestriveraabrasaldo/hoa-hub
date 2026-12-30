import { useState } from 'react';
import { dayAndTime } from '../../lib/dates.ts';
import { ticketTimes, timesText } from './pass-times.ts';
import { peopleText, typeName } from './pass-words.ts';
import type { Scan } from './scans-api.ts';
import styles from './scan.module.css';
import { WorkDays } from './ticket.tsx';
import { hoursText, weekdayAt, workOf } from './work-days.ts';

type ScannedPass = NonNullable<Scan['pass']>;

const EITHER = new Intl.ListFormat('en', { type: 'disjunction' });

const WORDS: Record<Scan['result'], string> = {
  valid: 'Valid',
  not_yet_valid: 'Not yet valid',
  expired: 'Expired',
  cancelled: 'Cancelled',
  paused: 'Paused',
  not_a_work_day: 'Not a work day',
  outside_work_hours: 'Outside the hours',
  not_approved: 'Not approved',
  already_used: 'Already used',
  checked_in_elsewhere: 'Already checked in',
  wrong_gate: 'Wrong gate',
  not_found: 'Pass not found',
};

const at = ({ pass }: Scan, which: 'startsAt' | 'endsAt'): string =>
  pass === null ? '' : dayAndTime(pass[which], pass.timeZone);
const weekday = ({ pass }: Scan, now: Date): string =>
  pass === null ? '' : weekdayAt(now, pass.timeZone).name;
/** The one thing more to know, under the stamp. */
const LINES: Record<Scan['result'], (scan: Scan, now: Date) => string> = {
  valid: (scan, now) =>
    scan.pass?.type === 'staff'
      ? `${weekday(scan, now)} is one of the work days`
      : `Until ${at(scan, 'endsAt')}`,
  not_yet_valid: (scan) => `It starts ${at(scan, 'startsAt')}.`,
  expired: (scan) => `It ended ${at(scan, 'endsAt')}.`,
  cancelled: () => 'This pass can’t be used any more.',
  not_approved: () => 'An admin has not approved this pass.',
  paused: () => 'The resident paused this pass.',
  not_a_work_day: (scan, now) => `This pass is not for ${weekday(scan, now)}s.`,
  outside_work_hours: ({ pass }) => {
    const work = pass === null ? null : workOf(pass);
    return work === null ? '' : `They can come in from ${hoursText(work)}.`;
  },
  already_used: ({ pass }) =>
    pass?.type === 'staff'
      ? 'They already came in today with this pass.'
      : 'A visitor already came in with this pass.',
  checked_in_elsewhere: ({ otherGates }) => `At ${otherGates.join(', ')}.`,
  wrong_gate: ({ otherGates }) =>
    otherGates.length === 0
      ? 'No gate lets visitors in for this lot yet. Ask your admin.'
      : `Use ${EITHER.format(otherGates)}.`,
  not_found: () => 'Check the code, or call the resident.',
};

/** `Ana Flores + 1`: who the pass is for, and how many come along. */
export function visitorsOf({ visitorName, people }: Pick<ScannedPass, 'visitorName' | 'people'>) {
  return people === 1 ? visitorName : `${visitorName} + ${String(people - 1)}`;
}

/** The answer to a scan, with what the guard has to know about the visit. */
export function ScanResult({ scan }: { readonly scan: Scan }) {
  const [now] = useState(() => new Date());
  const { result, pass } = scan;
  const work = pass === null ? null : workOf(pass);
  return (
    <>
      <Band isGood={result === 'valid'} line={LINES[result](scan, now)}>
        {WORDS[result]}
      </Band>
      {pass === null ? null : (
        <section aria-label="Pass" className={styles.details}>
          <h2 className={styles.visitor}>{visitorsOf(pass)}</h2>
          {work === null ? null : (
            <WorkDays days={work.workDays} today={weekdayAt(now, pass.timeZone).day} />
          )}
          <Facts
            items={[
              { label: 'Going to', value: `${pass.lotName}, ${pass.hoaName}` },
              { label: 'Purpose', value: typeName(pass) },
              ...(work === null
                ? [
                    { label: 'Time', value: timesText(pass) },
                    { label: 'People', value: peopleText(pass) },
                  ]
                : ticketTimes(pass)),
              ...(pass.plateNumber === null ? [] : [{ label: 'Plate', value: pass.plateNumber }]),
              ...(pass.note === null ? [] : [{ label: 'Note', value: pass.note }]),
            ]}
          />
        </section>
      )}
    </>
  );
}

/** A few facts, two beside each other. */
export function Facts({
  items,
}: {
  readonly items: readonly { readonly label: string; readonly value: string }[];
}) {
  return (
    <dl className={styles.facts}>
      {items.map(({ label, value }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The answer in one word on a green or a red band, to be read from an arm's length, and a line under it. */
export function Band({
  isGood,
  line,
  children,
}: {
  readonly isGood: boolean;
  readonly line: string;
  readonly children: string;
}) {
  return (
    <section
      aria-label="Result"
      className={isGood ? `${styles.band} ${styles.good}` : `${styles.band} ${styles.bad}`}
    >
      <svg aria-hidden="true" width="44" height="44" viewBox="0 0 24 24">
        <path d={isGood ? 'M5 12l5 5 9-10' : 'M6 6l12 12M18 6L6 18'} />
      </svg>
      <div>
        <output className={styles.word}>{children}</output>
        <p className={styles.line}>{line}</p>
      </div>
    </section>
  );
}
