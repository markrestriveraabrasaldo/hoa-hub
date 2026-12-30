import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useState } from 'react';
import { useParams } from 'react-router';
import { ButtonLink } from '../../components/button.tsx';
import { ChoiceField } from '../../components/choice-field.tsx';
import { DeskPage } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { RadioField } from '../../components/radio-field.tsx';
import { Pager } from '../../components/rows.tsx';
import { LOAD_ONCE, SupportDesk } from '../../components/support-desk.tsx';
import { localToday } from '../../lib/calendar.ts';
import { fetchHoaName } from '../../lib/hoa-name.ts';
import { PAGE_SIZE } from '../../lib/paging.ts';
import {
  fetchGateLog,
  fetchLogGates,
  fetchSupportGateLog,
  type GateLog,
  type LogFilter,
} from './gate-log-api.ts';
import { DayBar } from './day-bar.tsx';
import { VisitCards } from './gate-log-rows.tsx';
import { PassTabs } from './pass-tabs.tsx';
import styles from './gate-log.module.css';

const TODAY: LogFilter = { day: '', gateId: '' };
const ANY_GATE = { value: '', label: 'All gates' };

/** For an HOA Admin: every visitor to a lot of the HOA, at every gate they went through. */
export function HoaGateLogPage() {
  return (
    <DeskPage
      title="Gate log"
      summary="Visitors to your lots, at every gate they went through."
      action={<LogbookLink />}
    >
      <PassTabs />
      <AdminLog withHoa={false} />
    </DeskPage>
  );
}

/** For an Estate Admin: the gates of the estate, and no gate of a village. */
export function EstateGateLogPage() {
  return (
    <DeskPage
      title="Gate log"
      summary="Visits at the estate’s gates only."
      action={<LogbookLink />}
    >
      <AdminLog withHoa />
    </DeskPage>
  );
}

function LogbookLink() {
  return (
    <ButtonLink kind="secondary" to="/logbook">
      Add logbook visit
    </ButtonLink>
  );
}

function AdminLog({ withHoa }: { readonly withHoa: boolean }) {
  const [{ page, ...filter }, setShown] = useState({ ...TODAY, page: 1 });
  const gates = useQuery({
    queryKey: ['gate-log', 'gates'],
    queryFn: ({ signal }) => fetchLogGates(signal),
  });
  const log = useQuery({
    queryKey: ['gate-log', filter, page],
    queryFn: ({ signal }) => fetchGateLog(filter, page, signal),
    placeholderData: (last, query) => (isSameLog(query, ['gate-log', filter]) ? last : undefined),
  });
  return (
    <DayLog
      log={log}
      filter={filter}
      withHoa={withHoa}
      gates={gates.data}
      page={page}
      onPage={(next) => {
        setShown({ ...filter, page: next });
      }}
      onFilter={(next) => {
        setShown({ ...next, page: 1 });
      }}
    />
  );
}

/** A Product Owner's look at the gate log of one HOA. There is nothing to change here. */
export function SupportGateLogPage() {
  const { id = '' } = useParams();
  const [{ day, page }, setShown] = useState({ day: '', page: 1 });
  const hoa = useQuery({
    queryKey: ['hoas', 'name', id],
    queryFn: ({ signal }) => fetchHoaName(id, signal),
  });
  const log = useQuery({
    queryKey: ['support', id, 'gate-log', day, page],
    queryFn: () => fetchSupportGateLog(id, day, page),
    placeholderData: (last, query) =>
      isSameLog(query, ['support', id, 'gate-log', day]) ? last : undefined,
    ...LOAD_ONCE,
  });
  return (
    <SupportDesk hoaId={id} hoaName={hoa.data?.name}>
      <DayLog
        log={log}
        filter={{ day, gateId: '' }}
        withHoa={false}
        page={page}
        onPage={(next) => {
          setShown({ day, page: next });
        }}
        onFilter={(next) => {
          setShown({ day: next.day, page: 1 });
        }}
      />
    </SupportDesk>
  );
}

/** More gates than this stand in a list instead of side by side. */
const MOST_CHIPS = 6;

/** What was loaded last stands in for the next page of a day, and never for another day or gate. */
function isSameLog(query: { queryKey: readonly unknown[] } | undefined, key: readonly unknown[]) {
  return JSON.stringify(query?.queryKey.slice(0, -1)) === JSON.stringify(key);
}

function DayLog({
  log,
  filter: { day, gateId },
  withHoa,
  gates,
  page,
  onPage,
  onFilter,
}: {
  readonly log: UseQueryResult<GateLog>;
  readonly filter: LogFilter;
  readonly withHoa: boolean;
  /** To pick one. Left out, there is only the day to pick. */
  readonly gates?: readonly { readonly id: number; readonly name: string }[] | undefined;
  readonly page: number;
  readonly onPage: (page: number) => void;
  readonly onFilter: (filter: LogFilter) => void;
}) {
  const today = localToday();
  const total = log.data?.total;
  const choices = [
    ANY_GATE,
    ...(gates ?? []).map(({ id, name }) => ({ value: String(id), label: name })),
  ];
  const pickGate = (next: string) => {
    onFilter({ day, gateId: next });
  };
  return (
    <div className={styles.log}>
      <DayBar
        day={day === '' ? (log.data?.day ?? today) : day}
        today={today}
        line={
          total === undefined
            ? '\u00A0'
            : total === 0
              ? 'No visitors'
              : total === 1
                ? '1 visit'
                : `${String(total)} visits`
        }
        onDay={(next) => {
          onFilter({ day: next === today ? '' : next, gateId });
        }}
      />
      {gates === undefined || gates.length < 2 ? null : gates.length < MOST_CHIPS ? (
        <RadioField
          legend="Gate"
          name="gateId"
          look="chips"
          choices={choices}
          picked={gateId}
          onPick={pickGate}
        />
      ) : (
        <ChoiceField label="Gate" name="gateId" choices={choices} onPick={pickGate} />
      )}
      <Loaded query={log}>
        {(loaded) => (
          <>
            {loaded.total === 0 ? <p className={styles.none}>No visitors on this day.</p> : null}
            <VisitCards log={loaded} withHoa={withHoa} />
            <Pager page={page} pageSize={PAGE_SIZE} total={loaded.total} onPage={onPage} />
          </>
        )}
      </Loaded>
    </div>
  );
}
