import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { DeskPage } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Pager } from '../../components/rows.tsx';
import { TabIcon } from '../../components/tab-icon.tsx';
import { PAGE_SIZE } from '../../lib/paging.ts';
import { type AuditEntry, fetchAuditTrail } from './audit-api.ts';
import { actorOf, areaOf, detailOf, iconOf, isKeptOut, sentenceFor } from './audit-text.ts';
import bookStyles from './audit-trail.module.css';
import styles from './auth.module.css';

const MONTH = new Intl.DateTimeFormat('en', { month: 'short' });
const WEEKDAY = new Intl.DateTimeFormat('en', { weekday: 'long' });
const TIME = new Intl.DateTimeFormat('en', { timeStyle: 'short' });

/** What happened in an HOA or an estate, day by day, as a logbook. */
export function AuditTrailPage() {
  const [page, setPage] = useState(1);
  const trail = useQuery({
    queryKey: ['audit-trail', page],
    queryFn: ({ signal }) => fetchAuditTrail(page, signal),
    placeholderData: keepPreviousData,
  });

  return (
    <DeskPage title="Audit trail" summary="Who did what, and when">
      <Loaded query={trail}>
        {({ items, total }) => (
          <div className={bookStyles.book}>
            {total === 0 ? <p className={styles.intro}>Nothing has happened yet.</p> : null}
            {byDay(items).map(({ date, entries }) => (
              <section key={date.toDateString()} className={bookStyles.day}>
                <DayLeaf date={date} now={new Date(trail.dataUpdatedAt)} />
                <ul
                  aria-label={`Audit trail, ${MONTH.format(date)} ${String(date.getDate())}`}
                  className={bookStyles.entries}
                >
                  {entries.map((entry) => (
                    <Entry key={entry.id} entry={entry} />
                  ))}
                </ul>
              </section>
            ))}
            <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
            <p className={styles.helper}>Audit entries can’t be changed or deleted.</p>
          </div>
        )}
      </Loaded>
    </DeskPage>
  );
}

/** The entries of each day together, in the order they came in. */
function byDay(items: readonly AuditEntry[]) {
  const days: { date: Date; entries: AuditEntry[] }[] = [];
  for (const entry of items) {
    const last = days.at(-1);
    if (last?.date.toDateString() === entry.at.toDateString()) {
      last.entries.push(entry);
    } else {
      days.push({ date: entry.at, entries: [entry] });
    }
  }
  return days;
}

/** The day, as a leaf of a calendar. */
function DayLeaf({ date, now }: { readonly date: Date; readonly now: Date }) {
  return (
    <h2 className={bookStyles.leaf}>
      <span className={bookStyles.month}>{MONTH.format(date)}</span>{' '}
      <span className={bookStyles.date}>{date.getDate()}</span>{' '}
      <span className={bookStyles.word}>{wordFor(date, now)}</span>
    </h2>
  );
}

/** `Today`, `Yesterday` or the weekday. The year, once that is not this one. */
function wordFor(date: Date, now: Date): string {
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === now.toDateString()) {
    return 'Today';
  }
  if (date.toDateString() === yesterday.toDateString()) {
    return 'Yesterday';
  }
  return date.getFullYear() === now.getFullYear()
    ? WEEKDAY.format(date)
    : String(date.getFullYear());
}

function Entry({ entry }: { readonly entry: AuditEntry }) {
  const sentence = sentenceFor(entry);
  const actor = actorOf(entry);
  const detail = detailOf(entry);
  return (
    <li className={isKeptOut(entry) ? `${bookStyles.entry} ${bookStyles.alert}` : bookStyles.entry}>
      <p className={bookStyles.about}>
        <TabIcon name={iconOf(entry)} />
        <span>{areaOf(entry)}</span>
        <time dateTime={entry.at.toISOString()}>{TIME.format(entry.at)}</time>
      </p>
      <p className={bookStyles.sentence}>
        {sentence.startsWith(actor) ? (
          <>
            <strong>{actor}</strong>
            {sentence.slice(actor.length)}
          </>
        ) : (
          sentence
        )}
      </p>
      {detail === '' ? null : <p className={bookStyles.detail}>{detail}</p>}
    </li>
  );
}
