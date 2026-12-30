import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { BellLink } from '../../components/bell-link.tsx';
import { ButtonLink } from '../../components/button.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Pager } from '../../components/rows.tsx';
import { Screen } from '../../components/screen.tsx';
import { IndexTabs } from '../../components/tabs.tsx';
import { PAGE_SIZE } from '../../lib/paging.ts';
import { type PassTimes, stubTimes } from './pass-times.ts';
import {
  approvalText,
  lastVisitText,
  peopleText,
  typeName,
  visitedStatusOf,
} from './pass-words.ts';
import { fetchPasses, type PassGroup, type VisitedPass } from './passes-api.ts';
import styles from './passes.module.css';

const TABS = [
  { to: '/passes', label: 'Active' },
  { to: '/passes/history', label: 'History' },
];
const EMPTY = {
  active: 'No active passes. Create one for your next visitor.',
  history: 'Passes that ended or were cancelled show here.',
};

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
      <IndexTabs label="Active passes and history" tabs={TABS} />
      <Loaded query={passes} shape="stubs">
        {({ items, total, timeZone, needsApproval }) => (
          <>
            {total === 0 ? (
              <p className={styles.intro}>{EMPTY[group]}</p>
            ) : (
              <ul aria-label="Gate passes" className={styles.stubs}>
                {items.map((pass) => (
                  <Stub key={pass.id} pass={pass} times={{ ...pass, timeZone }} now={now} />
                ))}
              </ul>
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
