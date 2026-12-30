import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useState } from 'react';
import { useParams } from 'react-router';
import { Button, ButtonLink } from '../../components/button.tsx';
import { ChoiceField } from '../../components/choice-field.tsx';
import { DateField } from '../../components/date-field.tsx';
import { DeskPage, Sheet } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Pager } from '../../components/rows.tsx';
import { LOAD_ONCE, SupportDesk } from '../../components/support-desk.tsx';
import { IndexTabs } from '../../components/tabs.tsx';
import { localToday } from '../../lib/calendar.ts';
import { formatDay } from '../../lib/dates.ts';
import { textOf } from '../../lib/form.ts';
import { fetchHoaName } from '../../lib/hoa-name.ts';
import { PAGE_SIZE } from '../../lib/paging.ts';
import {
  fetchGateLog,
  fetchLogGates,
  fetchSupportGateLog,
  type GateLog,
  type LogFilter,
} from './gate-log-api.ts';
import { GateLogRows } from './gate-log-rows.tsx';
import { PASS_TABS } from './gate-passes-page.tsx';
import styles from './passes.module.css';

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
      <IndexTabs label="Gate passes" tabs={PASS_TABS} />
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
    placeholderData: keepPreviousData,
  });
  return (
    <LogSheet
      log={log}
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
    placeholderData: keepPreviousData,
    ...LOAD_ONCE,
  });
  return (
    <SupportDesk hoaId={id} hoaName={hoa.data?.name}>
      <LogSheet
        log={log}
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

function LogSheet({
  log,
  withHoa,
  gates,
  page,
  onPage,
  onFilter,
}: {
  readonly log: UseQueryResult<GateLog>;
  readonly withHoa: boolean;
  /** To pick one. Left out, there is only the day to pick. */
  readonly gates?: readonly { readonly id: number; readonly name: string }[] | undefined;
  readonly page: number;
  readonly onPage: (page: number) => void;
  readonly onFilter: (filter: LogFilter) => void;
}) {
  return (
    <Sheet title={log.data === undefined ? 'Gate log' : formatDay(log.data.day)}>
      {/* A button, so that a day that is half typed asks for nothing. */}
      <form
        className={styles.filter}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          onFilter({ day: textOf(form, 'day'), gateId: textOf(form, 'gateId') });
        }}
      >
        <DateField label="Day" name="day" empty="Today" last={localToday()} />
        {gates === undefined ? null : (
          <ChoiceField
            label="Gate"
            name="gateId"
            choices={[
              ANY_GATE,
              ...gates.map(({ id, name }) => ({ value: String(id), label: name })),
            ]}
          />
        )}
        <Button kind="secondary" busy={log.isPlaceholderData}>
          Show
        </Button>
      </form>
      <Loaded query={log}>
        {(loaded) => (
          <>
            {loaded.total === 0 ? <p className={styles.intro}>No visitors on this day.</p> : null}
            <GateLogRows log={loaded} withHoa={withHoa} />
            <Pager page={page} pageSize={PAGE_SIZE} total={loaded.total} onPage={onPage} />
          </>
        )}
      </Loaded>
    </Sheet>
  );
}
