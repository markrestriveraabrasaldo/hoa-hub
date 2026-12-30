import { QrCode } from '../../components/qr-code.tsx';
import { type Span } from '../../lib/calendar.ts';
import { formatDay } from '../../lib/dates.ts';
import { draftTime, ticketTimes } from './pass-times.ts';
import { aboutText, statusOf, typeName } from './pass-words.ts';
import type { PassType, VisitorPass } from './passes-api.ts';
import styles from './passes.module.css';
import { DAY_NAMES, daysText, hoursText, type Work } from './work-days.ts';

const OVER = 'This pass can’t be used any more.';
/** Why there are no codes on the ticket. */
const NO_CODES: Record<VisitorPass['status'], string> = {
  active: 'Only the person who made this pass can see its codes.',
  waiting_approval: 'The QR code and the backup code show here once the pass is approved.',
  rejected: OVER,
  not_approved: OVER,
  cancelled: OVER,
  ended: OVER,
};

/** The pass as a paper ticket: who comes and when, then the codes for the gate below the perforation. */
export function Ticket({
  pass,
  link,
  stamp: { look, word } = statusOf(pass),
  isNew = false,
}: {
  readonly pass: Omit<VisitorPass, 'gates'>;
  /** What the QR code opens. Empty for someone who can't have it. */
  readonly link: string | null;
  /** What the pass is now. A visitor's own page does not say where they are. */
  readonly stamp?: Pick<ReturnType<typeof statusOf>, 'look' | 'word'>;
  /** It was made a moment ago, so it comes out of the printer. */
  readonly isNew?: boolean;
}) {
  const { backupCode, people } = pass;
  const ticket = (
    <section aria-label="Gate pass" className={styles.ticket}>
      <div className={styles.front}>
        <p className={styles.head}>
          <span>Gate pass</span> <span>{pass.hoaName}</span>
        </p>
        <h2 className={styles.visitor}>
          {people === 1 ? pass.visitorName : `${pass.visitorName} + ${String(people - 1)}`}
        </h2>
        <p className={styles.going}>
          {typeName(pass)} · going to {pass.lotName}
        </p>
        {pass.workDays === null ? null : <WorkDays days={pass.workDays} />}
        <dl className={styles.fields}>
          {[
            ...ticketTimes(pass),
            ...(pass.workDays === null ? [{ label: 'People', value: String(people) }] : []),
          ].map(({ label, value }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className={styles.back}>
        {pass.status !== 'active' || backupCode === null || link === null ? (
          <>
            <p className={styles.helper}>{NO_CODES[pass.status]}</p>
            <span className={`${styles.stamp} ${styles[look]}`}>{word}</span>
          </>
        ) : (
          <>
            <QrCode link={link} label="QR code of this pass" isNew={isNew} />
            <div className={styles.beside}>
              <div>
                <p className={styles.codeLabel}>Backup code</p>
                <p className={styles.code}>{`${backupCode.slice(0, 4)} ${backupCode.slice(4)}`}</p>
              </div>
              <span className={`${styles.stamp} ${styles[look]}`}>{word}</span>
            </div>
          </>
        )}
      </div>
    </section>
  );
  return isNew ? <div className={styles.printer}>{ticket}</div> : ticket;
}

/** The same ticket while it is filled in, or while an admin decides on it. It has no codes yet, so there is nothing to tear off. */
export function DraftTicket({
  label = 'The pass so far',
  visitorName,
  type,
  people,
  lotName,
  times,
  work,
}: {
  readonly visitorName: string;
  readonly type: PassType;
  readonly people: number;
  readonly lotName: string;
  readonly times: Span;
  /** For household staff, instead of the times. `until` is their last day. */
  readonly work?: (Work & { readonly until: string }) | undefined;
  readonly label?: string;
}) {
  return (
    <section aria-label={label} className={styles.ticket}>
      <div className={`${styles.front} ${styles.draft}`}>
        <p className={styles.head}>
          <span>Gate pass</span> <span>{lotName}</span>
        </p>
        <p className={visitorName === '' ? `${styles.visitor} ${styles.missing}` : styles.visitor}>
          {visitorName === '' ? 'Visitor’s name' : visitorName}
        </p>
        <p className={styles.going}>{aboutText({ type, people })}</p>
        {work === undefined ? null : <WorkDays days={work.workDays} />}
        <dl className={styles.fields}>
          {(work === undefined
            ? [
                { label: 'Starts', value: draftTime(times.start) },
                { label: 'Ends', value: draftTime(times.end) },
              ]
            : [
                { label: daysText(work.workDays), value: hoursText(work) },
                { label: 'Until', value: formatDay(work.until) },
              ]
          ).map(({ label: name, value }) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

/** The seven days of the week, with those they come filled in. The words beside it say the same. */
export function WorkDays({
  days,
  today,
}: {
  readonly days: readonly number[];
  readonly today?: number;
}) {
  return (
    <div
      aria-hidden="true"
      className={today === undefined ? styles.week : `${styles.week} ${styles.onSheet}`}
    >
      {DAY_NAMES.map((name, day) => (
        <span
          key={name}
          className={[days.includes(day) && styles.works, day === today && styles.today]
            .filter(Boolean)
            .join(' ')}
        >
          {name.charAt(0)}
        </span>
      ))}
    </div>
  );
}
