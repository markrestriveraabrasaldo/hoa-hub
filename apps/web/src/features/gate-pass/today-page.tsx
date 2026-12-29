import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { Loaded } from '../../components/loaded.tsx';
import { Pager } from '../../components/rows.tsx';
import { Paper, Screen } from '../../components/screen.tsx';
import { Note } from '../../components/slip.tsx';
import { ApiError } from '../../lib/api-client.ts';
import { PAGE_SIZE } from '../../lib/paging.ts';
import { fetchGateToday } from './gate-log-api.ts';
import { GateLogRows } from './gate-log-rows.tsx';
import styles from './gate-pass.module.css';

/** For a guard: who came, left or was sent away today at the gate where they are on duty. */
export function TodayPage() {
  const [page, setPage] = useState(1);
  const today = useQuery({
    queryKey: ['gate-log', 'today', page],
    queryFn: ({ signal }) => fetchGateToday(page, signal),
    placeholderData: keepPreviousData,
    // As on the scan page: it says at once that there is no connection, and keeps nothing.
    networkMode: 'always',
    gcTime: 0,
  });
  const isOffDuty = today.error instanceof ApiError && today.error.code === 'not_on_duty';

  return (
    <Screen title="Today" kicker={isOffDuty ? undefined : today.data?.gate}>
      {isOffDuty ? (
        <Note>
          Choose the gate you are on duty at first, on the <Link to="/gate">Gate</Link> page.
        </Note>
      ) : (
        <Loaded query={today}>
          {(log) => (
            <>
              <p className={styles.intro}>
                {`Checked in ${String(log.checkedIn)} · Checked out ${String(log.checkedOut)}`}
              </p>
              {log.total === 0 ? <Note>No visitors at this gate yet today.</Note> : null}
              {log.total === 0 ? null : (
                <Paper isWide>
                  <GateLogRows log={log} withHoa withGate={false} />
                  <Pager page={page} pageSize={PAGE_SIZE} total={log.total} onPage={setPage} />
                </Paper>
              )}
            </>
          )}
        </Loaded>
      )}
    </Screen>
  );
}
