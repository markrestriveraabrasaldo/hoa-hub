import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Arrow } from '../../components/arrow.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Pager, Stamp } from '../../components/rows.tsx';
import { newNewsQuery } from '../../hooks/use-new-news.ts';
import { formatDay, nearDay, wallClock } from '../../lib/dates.ts';
import { formatAmount } from '../../lib/money.ts';
import { PAGE_SIZE } from '../../lib/paging.ts';
import {
  fetchNews,
  isAboutMoney,
  markNewsSeen,
  type MoneyNews,
  type News,
  type PassNews,
  type PostNews,
} from './news-api.ts';
import styles from './news.module.css';
import { timeOfDay } from './pass-times.ts';
import { peopleText } from './pass-words.ts';
import stubStyles from './passes.module.css';
import { REFUSAL_REASONS } from './scans-api.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

/** What the signed-in person was told, day by day, as the stubs of a gate logbook. */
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
  const queryClient = useQueryClient();
  const { mutate: markSeen } = useMutation({
    mutationFn: markNewsSeen,
    // Only the number. The list keeps its marks, because the person is reading it.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: newNewsQuery.queryKey }),
  });
  const newest = news.data?.items.find(({ isNew }) => isNew)?.id;
  useEffect(() => {
    if (newest !== undefined) {
      markSeen(newest);
    }
  }, [newest, markSeen]);
  return (
    <Loaded query={news} shape="stubs">
      {({ items, total, timeZone }) => (
        <div className={styles.news}>
          {total === 0 ? <p className={styles.quiet}>Nothing yet.</p> : null}
          {byDay(items, now, timeZone).map(({ day, news: some }) => (
            <section key={day} className={styles.day}>
              <h2 className={styles.dayName}>{day}</h2>
              <ul aria-label={day} className={styles.stubs}>
                {some.map((item) => (
                  <li key={item.id}>
                    <NewsStub news={item} passesAt={passesAt} timeZone={timeZone} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
          <p className={styles.quiet}>
            We also email you, except when household staff come and go.
          </p>
        </div>
      )}
    </Loaded>
  );
}

/** The news of each day under its name, in the order they came in. */
function byDay(items: readonly News[], now: Date, timeZone: string) {
  const today = wallClock(now, timeZone).slice(0, 10);
  const yesterday = new Date(Date.parse(today) - DAY_MS).toISOString().slice(0, 10);
  const days: { day: string; news: News[] }[] = [];
  for (const item of items) {
    const date = wallClock(new Date(item.at), timeZone).slice(0, 10);
    const day = date === today ? 'Today' : date === yesterday ? 'Yesterday' : formatDay(date);
    const last = days.at(-1);
    if (last?.day === day) {
      last.news.push(item);
    } else {
      days.push({ day, news: [item] });
    }
  }
  return days;
}

/** The time, who or what it was about, and a stamp with what happened. */
function NewsStub({
  news,
  passesAt,
  timeZone,
}: {
  readonly news: News;
  readonly passesAt: string;
  readonly timeZone: string;
}) {
  const [time = '', half] = timeOfDay(news.at, timeZone).split(' ');
  const { stamp, look, title, details, to, spoken } = isAboutMoney(news)
    ? moneyWords(news)
    : news.kind === 'pages_changed'
      ? SITE_WORDS
      : news.kind === 'announcement'
        ? postWords(news)
        : passWords(news, passesAt);
  const className = [
    stubStyles.stub,
    look === 'problem' && news.kind !== 'announcement' && styles.problem,
    news.isNew && styles.new,
  ]
    .filter(Boolean)
    .join(' ');
  const content = (
    <>
      <time dateTime={news.at} className={stubStyles.when}>
        {/* Under each other, times are easier to read when all have minutes. */}
        <b>{time.includes(':') ? time : `${time}:00`}</b> {half}
      </time>{' '}
      <span className={stubStyles.who}>
        {news.isNew ? <span className={styles.newMark}>New </span> : null}
        <b>{title}</b> {details.join(' · ')}
      </span>{' '}
      <span className={styles.end}>
        <Stamp kind={look}>{stamp}</Stamp>
        {to === null ? null : <Arrow points="on" />}
      </span>
    </>
  );
  return to === null ? (
    <div className={className}>{content}</div>
  ) : (
    <Link
      to={to}
      // Read aloud, a sentence says more than a time, a name and a stamp.
      aria-label={[...(news.isNew ? ['New'] : []), ...spoken, timeOfDay(news.at, timeZone)].join(
        ', ',
      )}
      className={className}
    >
      {content}
    </Link>
  );
}

/** What a stub says, and where it leads. */
interface Words {
  readonly stamp: string;
  readonly look: 'good' | 'closed' | 'problem' | 'waiting';
  readonly title: string;
  readonly details: readonly string[];
  readonly to: string | null;
  readonly spoken: readonly string[];
}

/** The line leads to the privacy policy, which links to the terms. */
const SITE_WORDS: Words = {
  stamp: 'Changed',
  look: 'closed',
  title: 'Privacy policy and terms',
  details: ['Read what is new'],
  to: '/privacy',
  spoken: ['The privacy policy and the terms were changed'],
};

/** The line leads to the post. An Important one has the red stamp. */
function postWords({ announcementId, title, isImportant }: PostNews): Words {
  return {
    stamp: 'News',
    look: isImportant ? 'problem' : 'waiting',
    title,
    details: isImportant ? ['Announcement', 'Important'] : ['Announcement'],
    to: `/announcements/${String(announcementId)}`,
    spoken: [`${isImportant ? 'Important announcement' : 'Announcement'}: ${title}`],
  };
}

function passWords(news: PassNews, passesAt: string): Words {
  const details = detailsOf(news);
  return {
    ...STAMPS[news.kind],
    title: news.kind === 'scans_paused' ? 'Scanning paused' : (news.visitorName ?? 'Your visitor'),
    details,
    to: news.passId === null ? null : `${passesAt}/${String(news.passId)}`,
    spoken: [sentenceOf(news), ...details.slice(1)],
  };
}

const PAYMENT_WORDS = {
  payment_approved: { stamp: 'Approved', look: 'good', said: 'was approved' },
  payment_rejected: { stamp: 'Rejected', look: 'problem', said: 'was rejected' },
  payment_reversed: { stamp: 'Reversed', look: 'problem', said: 'was reversed' },
} as const;

/** Why a payment was rejected or reversed is on its own page. */
function moneyWords(news: MoneyNews): Words {
  const amount = formatAmount(news.amount, news.currency);
  if (news.kind === 'bills_overdue') {
    const title = news.bills === 1 ? 'Overdue bill' : `${String(news.bills)} overdue bills`;
    const since = `was due ${nearDay(news.dueOn)}`;
    return {
      stamp: 'Overdue',
      look: 'problem',
      title,
      details: [amount, news.bills === 1 ? since : `the first ${since}`],
      to: '/bills',
      spoken: [title, amount, since],
    };
  }
  if (!('paymentId' in news)) {
    const isSent = news.kind === 'refund_recorded';
    return {
      stamp: isSent ? 'Sent' : 'Reversed',
      look: isSent ? 'good' : 'problem',
      title: 'Refund',
      details: [amount],
      to: '/bills/payments',
      spoken: [`Your refund of ${amount} was ${isSent ? 'sent' : 'reversed'}`],
    };
  }
  const { stamp, look, said } = PAYMENT_WORDS[news.kind];
  const sentIn =
    news.kind === 'payment_approved' && news.claimed !== news.amount
      ? [`you sent in ${formatAmount(news.claimed, news.currency)}`]
      : [];
  return {
    stamp,
    look,
    title: 'Payment',
    details: [amount, ...sentIn],
    to: `/bills/payments/${String(news.paymentId)}`,
    spoken: [`Your payment of ${amount} ${said}`, ...sentIn],
  };
}

const STAMPS = {
  checked_in: { stamp: 'In', look: 'good' },
  checked_out: { stamp: 'Out', look: 'closed' },
  entry_refused: { stamp: 'Refused', look: 'problem' },
  pass_approved: { stamp: 'Approved', look: 'good' },
  pass_rejected: { stamp: 'Rejected', look: 'problem' },
  pass_not_approved: { stamp: 'Expired', look: 'problem' },
  scans_paused: { stamp: 'Paused', look: 'problem' },
} as const;

function sentenceOf({ kind, gate, visitorName }: PassNews): string {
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
      return `The pass of ${visitor} expired`;
    case 'scans_paused':
    default:
      return `Scanning was paused at ${place}`;
  }
}

/** Where it happened, or that it is about the pass, and what more there is to say. */
function detailsOf({
  kind,
  gate,
  people,
  guard,
  reason,
  note,
  rejectionReason,
}: PassNews): string[] {
  const count = people === null ? null : peopleText({ people });
  const place = gate ?? 'The gate';
  const details = {
    checked_in: [place, count],
    checked_out: [place, count],
    entry_refused: [place, note ?? REFUSAL_REASONS.find(({ value }) => value === reason)?.label],
    pass_approved: ['Gate pass', count],
    pass_rejected: ['Gate pass', rejectionReason],
    pass_not_approved: ['Gate pass', 'Not approved in time'],
    scans_paused: [place, `${guard ?? 'A guard'} tried too many wrong codes`],
  };
  return details[kind].filter((part) => typeof part === 'string');
}
