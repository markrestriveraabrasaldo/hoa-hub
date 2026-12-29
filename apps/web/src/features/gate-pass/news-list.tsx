import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { Link } from 'react-router';
import { Sheet } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Pager } from '../../components/rows.tsx';
import { wallClock } from '../../lib/dates.ts';
import { PAGE_SIZE } from '../../lib/paging.ts';
import { fetchNews, type News } from './news-api.ts';
import styles from './news.module.css';
import { dayAndTime, timeOfDay } from './pass-times.ts';
import { peopleText } from './pass-words.ts';
import { REFUSAL_REASONS } from './scans-api.ts';

/** What the signed-in person was told: today, and before that. */
export function NewsList({
  passesAt,
}: {
  /** Where the pages of passes are, for a member or an admin. */
  readonly passesAt: '/passes' | '/gate-passes';
}) {
  const [page, setPage] = useState(1);
  const [now] = useState(() => new Date());
  const news = useQuery({
    queryKey: ['notifications', page],
    queryFn: ({ signal }) => fetchNews(page, signal),
    placeholderData: keepPreviousData,
  });
  return (
    <Loaded query={news}>
      {({ items, total, timeZone }) => {
        const today = wallClock(now, timeZone).slice(0, 10);
        const isToday = ({ at }: News) => wallClock(new Date(at), timeZone) >= today;
        const groups = [
          { title: 'Today', items: items.filter(isToday), timeOf: timeOfDay },
          {
            title: 'Earlier',
            items: items.filter((item) => !isToday(item)),
            timeOf: dayAndTime,
          },
        ];
        return (
          <>
            {total === 0 ? <p className={styles.quiet}>Nothing yet.</p> : null}
            {groups.map(({ title, items: some, timeOf }) =>
              some.length === 0 ? null : (
                <Sheet key={title} title={title}>
                  <ul aria-label={title} className={styles.list}>
                    {some.map((item) => (
                      <li key={item.id}>
                        <NewsRow
                          to={item.passId === null ? null : `${passesAt}/${String(item.passId)}`}
                          look={LOOKS[item.kind]}
                          title={titleOf(item)}
                          line={[...detailsOf(item), timeOf(item.at, timeZone)].join(' · ')}
                        />
                      </li>
                    ))}
                  </ul>
                </Sheet>
              ),
            )}
            <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
            <p className={styles.quiet}>We also email you each of these.</p>
          </>
        );
      }}
    </Loaded>
  );
}

function NewsRow({
  to,
  look,
  title,
  line,
}: {
  readonly to: string | null;
  readonly look: 'good' | 'closed' | 'problem';
  readonly title: string;
  readonly line: string;
}) {
  const text: ReactNode = (
    <>
      <span className={styles.title}>{title}</span> <span className={styles.line}>{line}</span>
    </>
  );
  const className = `${styles.row} ${styles[look]}`;
  return to === null ? (
    <div className={className}>{text}</div>
  ) : (
    <Link to={to} className={className}>
      {text}
    </Link>
  );
}

const LOOKS = {
  checked_in: 'good',
  checked_out: 'closed',
  entry_refused: 'problem',
  pass_approved: 'good',
  pass_rejected: 'problem',
  pass_not_approved: 'problem',
  scans_paused: 'problem',
} as const;

function titleOf({ kind, gate, visitorName }: News): string {
  const visitor = visitorName ?? 'Your visitor';
  const place = gate ?? 'the gate';
  switch (kind) {
    case 'checked_in':
      return `${visitor} checked in at ${place}`;
    case 'checked_out':
      return `${visitor} checked out at ${place}`;
    case 'entry_refused':
      return `${visitor} was refused at ${place}`;
    case 'pass_approved':
      return `The pass of ${visitor} was approved`;
    case 'pass_rejected':
      return `The pass of ${visitor} was rejected`;
    case 'pass_not_approved':
      return `The pass of ${visitor} was not approved in time`;
    case 'scans_paused':
    default:
      return `Scanning was paused at ${place}`;
  }
}

/** What more there is to say, before the time. */
function detailsOf({ kind, people, guard, reason, note, rejectionReason }: News): string[] {
  if (kind === 'scans_paused') {
    return [`${guard ?? 'A guard'} tried too many wrong codes`];
  }
  if (kind === 'entry_refused') {
    const why = REFUSAL_REASONS.find(({ value }) => value === reason)?.label;
    return [note, note === null ? why : null].filter((part) => typeof part === 'string');
  }
  if (kind === 'pass_rejected') {
    return rejectionReason === null ? [] : [rejectionReason];
  }
  return people === null ? [] : [peopleText({ people })];
}
