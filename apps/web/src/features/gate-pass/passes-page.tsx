import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { Arrow } from '../../components/arrow.tsx';
import { BellLink } from '../../components/bell-link.tsx';
import { ButtonLink } from '../../components/button.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Pager } from '../../components/rows.tsx';
import { Screen } from '../../components/screen.tsx';
import { IndexTabs } from '../../components/tabs.tsx';
import { PAGE_SIZE } from '../../lib/paging.ts';
import { type PassTimes, stubTimes, ticketTimes } from './pass-times.ts';
import {
  approvalText,
  lastVisitText,
  peopleText,
  typeName,
  visitedStatusOf,
} from './pass-words.ts';
import { fetchPasses, type PassGroup, type VisitedPass } from './passes-api.ts';
import styles from './passes.module.css';

/** The passes of a member's lot. */
export function PassesPage({ group }: { readonly group: PassGroup }) {
  // Its own list for each tab, which starts at the first page.
  return <Passes key={group} group={group} />;
}

function Passes({ group }: { readonly group: PassGroup }) {
  const [page, setPage] = useState(1);
  const [now] = useState(() => new Date());
  const passes = useQuery({
    queryKey: ['passes', group, page],
    queryFn: ({ signal }) => fetchPasses(group, page, signal),
    placeholderData: keepPreviousData,
  });

  return (
    <Screen
      title="Gate passes"
      kicker={
        passes.data === undefined
          ? undefined
          : `${String(passes.data.activeCount)} of ${String(passes.data.activeLimit)} active passes`
      }
      action={
        <>
          <BellLink />
          <ButtonLink to="/passes/new">New pass</ButtonLink>
        </>
      }
    >
      <IndexTabs
        label="Active passes and history"
        tabs={[
          { to: '/passes', label: 'Active', count: passes.data?.activeCount },
          { to: '/passes/history', label: 'History' },
        ]}
      />
      <Loaded query={passes} shape="stubs">
        {({ items, total, timeZone, needsApproval }) => (
          <>
            {total > 0 ? (
              <Listed
                items={items}
                timeZone={timeZone}
                now={now}
                // Only at the start of the list, which is in the order they come.
                hasNext={group === 'active' && page === 1}
              />
            ) : group === 'active' ? (
              <NobodyComing />
            ) : (
              <p className={styles.intro}>Passes that ended or were cancelled show here.</p>
            )}
            <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
            {group === 'active' ? (
              <p className={styles.helper}>{approvalText(needsApproval)}</p>
            ) : null}
          </>
        )}
      </Loaded>
    </Screen>
  );
}

/** Someone who came and left is no longer to come. */
function isOver(pass: VisitedPass): boolean {
  return visitedStatusOf(pass).look === 'closed';
}

function Listed({
  items,
  timeZone,
  now,
  hasNext,
}: {
  readonly items: readonly VisitedPass[];
  readonly timeZone: string;
  readonly now: Date;
  readonly hasNext: boolean;
}) {
  const next = hasNext ? items.find((pass) => !isOver(pass)) : undefined;
  const rest = items.filter((pass) => pass !== next);
  return (
    <>
      {next === undefined ? null : (
        <section aria-labelledby="next-pass" className={styles.group}>
          <h2 id="next-pass" className={styles.divider}>
            {next.visits.at(-1)?.status === 'in' ? 'Here now' : 'Next to come'}
          </h2>
          <NextTicket pass={next} times={{ ...next, timeZone }} />
        </section>
      )}
      {rest.length === 0 ? null : (
        <section className={styles.group}>
          {next === undefined ? null : (
            <h2 className={styles.divider}>{rest.some(isOver) ? 'Other passes' : 'Later'}</h2>
          )}
          <ul aria-label="Gate passes" className={styles.stubs}>
            {rest.map((pass) => (
              <Stub key={pass.id} pass={pass} times={{ ...pass, timeZone }} now={now} />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/** The pass that is needed first, as the ticket it is. Its codes are one press away. */
function NextTicket({ pass, times }: { readonly pass: VisitedPass; readonly times: PassTimes }) {
  const { look, word } = visitedStatusOf(pass);
  return (
    <Link to={`/passes/${String(pass.id)}`} className={`${styles.ticket} ${styles.next}`}>
      <span className={styles.front}>
        <span className={styles.visitor}>{pass.visitorName}</span>{' '}
        <span className={styles.going}>
          {typeName(pass)} · {peopleText(pass)}
        </span>{' '}
        <span className={styles.fields}>
          {ticketTimes(times).map(({ label, value }) => (
            <span key={label}>
              <small>{label}</small> <b>{value}</b>{' '}
            </span>
          ))}
        </span>
      </span>
      <span className={styles.back}>
        <span className={styles.nextLine}>
          {lastVisitText(pass, times.timeZone) ??
            (pass.status === 'active' ? 'Ready to share' : 'Waiting for your HOA Admin')}
        </span>{' '}
        <span className={`${styles.nextStatus} ${styles[look]}`}>{word}</span>
        <Arrow points="on" />
      </span>
    </Link>
  );
}

/** An empty place for a ticket, and how to fill it. */
function NobodyComing() {
  return (
    <div className={styles.blank}>
      <svg aria-hidden="true" width="120" height="62" viewBox="0 0 120 62">
        <path
          d="M6 6h108v16a9 9 0 0 0 0 18v16H6V40a9 9 0 0 0 0-18zM40 6v50"
          strokeDasharray="5 6"
        />
        <path d="M54 24h42M54 36h26" />
      </svg>
      <h2>No visitors coming</h2>
      <p>Make a pass, then send the link to your visitor. The guard scans it at the gate.</p>
      <ButtonLink to="/passes/new">Make a pass</ButtonLink>
    </div>
  );
}

function Stub({
  pass,
  times,
  now,
}: {
  readonly pass: VisitedPass;
  readonly times: PassTimes;
  readonly now: Date;
}) {
  const [day, hours] = stubTimes(times, now);
  const { look, word } = visitedStatusOf(pass);
  const visited = lastVisitText(pass, times.timeZone);
  return (
    <li>
      <Link to={`/passes/${String(pass.id)}`} className={styles.stub}>
        <span className={styles.when}>
          <span>{day}</span> {/* On two lines it breaks after the dash, not before AM or PM. */}
          <b>{hours.replaceAll(' ', '\u00A0')}</b>
        </span>{' '}
        <span className={styles.who}>
          <b>{pass.visitorName}</b>{' '}
          <span>
            {typeName(pass)} · {peopleText(pass)}
          </span>
          {visited === null ? null : <span> {visited}</span>}
        </span>{' '}
        <span className={`${styles.status} ${styles[look]}`}>{word}</span>
      </Link>
    </li>
  );
}
