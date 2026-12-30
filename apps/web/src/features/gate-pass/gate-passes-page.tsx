import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../components/button.tsx';
import { CheckList } from '../../components/check-list.tsx';
import { DeskPage, Sheet, Sheets } from '../../components/desk.tsx';
import { useSayDone } from '../../components/done-slip.tsx';
import { Drawer, DrawerHint, WithDrawer } from '../../components/drawer.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { ReasonForm } from '../../components/reason-form.tsx';
import { Leaders, Pager, RowButton } from '../../components/rows.tsx';
import { Confirmation, Warning } from '../../components/slip.tsx';
import { useOpened } from '../../hooks/use-opened.ts';
import { wallClock } from '../../lib/dates.ts';
import { generalError } from '../../lib/form.ts';
import { PAGE_SIZE } from '../../lib/paging.ts';
import { LotsWithPasses } from './lots-sheet.tsx';
import { PassTabs, useWaitingPasses, WAITING_KEY } from './pass-tabs.tsx';
import { stubTimes } from './pass-times.ts';
import { aboutText, TYPES } from './pass-words.ts';
import {
  approvePass,
  changePassSettings,
  fetchPassSettings,
  type PassSettings,
  rejectPass,
  type WaitingPass,
} from './passes-api.ts';
import styles from './passes.module.css';
import { DraftTicket } from './ticket.tsx';
import { workOf } from './work-days.ts';

const SETTINGS_KEY = ['pass-settings'];

/** The passes that wait for an HOA Admin. */
export function PassApprovalsPage() {
  const [page, setPage] = useState(1);
  const [now] = useState(() => new Date());
  const waiting = useWaitingPasses(page);
  // The pass itself, so that it stays open, with the reason, when another admin was first.
  const opened = useOpened<WaitingPass>();
  const items = waiting.data?.items ?? [];
  const pass = opened.item;
  const timeZone = waiting.data?.timeZone ?? 'UTC';

  return (
    <DeskPage
      title="Gate passes"
      summary="Approve a pass before it starts. One that nobody approved in time can’t be used."
    >
      <PassTabs />
      <WithDrawer
        beside={
          pass !== null ? (
            <Drawer label={`The pass of ${pass.visitorName}`} onClose={opened.close}>
              <Decide key={pass.id} pass={pass} timeZone={timeZone} onDone={opened.close} />
            </Drawer>
          ) : items.length === 0 ? null : (
            <DrawerHint>Press a pass to see it, then approve or reject it.</DrawerHint>
          )
        }
      >
        <Loaded query={waiting} shape="stubs">
          {({ items: shown, total }) => (
            <>
              {total === 0 ? <p className={styles.intro}>No passes are waiting.</p> : null}
              <ul aria-label="Passes to approve" className={styles.stubs}>
                {shown.map((one) => (
                  <WaitingStub
                    key={one.id}
                    pass={one}
                    times={stubTimes({ ...one, timeZone }, now)}
                    isOpen={one.id === pass?.id}
                    onPress={(button) => {
                      opened.show(one, button);
                    }}
                  />
                ))}
              </ul>
              <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
            </>
          )}
        </Loaded>
      </WithDrawer>
    </DeskPage>
  );
}

function WaitingStub({
  pass,
  times: [day, hours],
  isOpen,
  onPress,
}: {
  readonly pass: WaitingPass;
  readonly times: readonly [string, string];
  readonly isOpen: boolean;
  readonly onPress: (button: HTMLButtonElement) => void;
}) {
  return (
    <li className={isOpen ? `${styles.stub} ${styles.picked}` : styles.stub}>
      <span className={styles.when}>
        <span>{day}</span> <b>{hours.replaceAll(' ', '\u00A0')}</b>
      </span>{' '}
      <span className={styles.who}>
        <b>{pass.visitorName}</b> <span>{aboutText(pass)}</span> <span>{pass.lot.name}</span>
      </span>{' '}
      <span className={styles.opens}>
        <RowButton
          label={`Open the pass of ${pass.visitorName}`}
          isOpen={isOpen}
          onPress={onPress}
        />
      </span>
    </li>
  );
}

/** One pass as its ticket, and the decision on it. */
function Decide({
  pass,
  timeZone,
  onDone,
}: {
  readonly pass: WaitingPass;
  readonly timeZone: string;
  readonly onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const [rejecting, setRejecting] = useState(false);
  // Also after a refusal, which means that the list is old.
  const onSettled = () =>
    Promise.all(
      [WAITING_KEY, ['audit-trail']].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    );
  const sayDone = useSayDone();
  const approve = useMutation({
    mutationFn: approvePass,
    onSettled,
    onSuccess: () => {
      sayDone(`The pass of ${pass.visitorName} is approved.`);
      onDone();
    },
  });
  const reject = useMutation({
    mutationFn: rejectPass,
    onSettled,
    onSuccess: () => {
      sayDone(`The pass of ${pass.visitorName} is rejected. The members of the lot can see why.`);
      onDone();
    },
  });
  const warning = generalError(approve.error, []);
  const clock = (at: string) => wallClock(new Date(at), timeZone);
  const work = workOf(pass);
  const optional = [
    { label: 'Plate', value: pass.plateNumber },
    { label: 'Note', value: pass.note },
    { label: 'Comes in', value: pass.multiDay ? 'Once a day' : null },
  ].flatMap(({ label, value }) => (value === null ? [] : [{ label, value }]));

  return (
    <>
      <DraftTicket
        label="Gate pass"
        visitorName={pass.visitorName}
        type={pass.type}
        people={pass.people}
        lotName={pass.lot.name}
        times={{ start: clock(pass.startsAt), end: clock(pass.endsAt) }}
        work={work === null ? undefined : { ...work, until: clock(pass.endsAt).slice(0, 10) }}
      />
      <Leaders
        items={[{ label: 'Asked by', value: pass.createdBy ?? 'Former resident' }, ...optional]}
      />
      {work === null ? null : (
        <p className={styles.helper}>
          You approve it once. The guard still checks an ID every day, and the pass stops when the
          resident leaves the HOA.
        </p>
      )}
      {rejecting ? (
        <ReasonForm
          sendWord="Reject pass"
          hint="The members of the lot see this. For example: No work permit yet."
          busy={reject.isPending}
          error={reject.error}
          onSend={(reason) => {
            reject.mutate({ id: pass.id, reason });
          }}
          onBack={() => {
            setRejecting(false);
          }}
        />
      ) : (
        <>
          {warning === null ? null : <Warning>{warning}</Warning>}
          <div className={styles.pair}>
            <Button
              busy={approve.isPending}
              onPress={() => {
                approve.mutate(pass.id);
              }}
            >
              Approve
            </Button>
            <Button
              kind="destructive"
              busy={approve.isPending}
              onPress={() => {
                setRejecting(true);
              }}
            >
              Reject
            </Button>
          </div>
        </>
      )}
    </>
  );
}

/** The passes of one lot, found by its number. */
export function PassLotsPage() {
  return (
    <DeskPage
      title="Gate passes"
      summary="Find a lot to see its passes, make one for it or raise its limit."
    >
      <PassTabs />
      <LotsWithPasses />
    </DeskPage>
  );
}

/** An admin has to approve these in every HOA. */
const ALWAYS = ['construction', 'staff'];

/** Which types of passes have to wait for an HOA Admin. */
export function PassRulesPage() {
  const settings = useQuery({
    queryKey: SETTINGS_KEY,
    queryFn: ({ signal }) => fetchPassSettings(signal),
  });
  return (
    <DeskPage
      title="Gate passes"
      summary="Construction and household staff passes always wait for you."
    >
      <PassTabs />
      <Sheets>
        <Sheet title="Gate pass approval">
          <Loaded query={settings}>{(loaded) => <SettingsForm loaded={loaded} />}</Loaded>
        </Sheet>
      </Sheets>
    </DeskPage>
  );
}

function SettingsForm({ loaded }: { readonly loaded: PassSettings }) {
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: changePassSettings,
    onSuccess: () =>
      Promise.all(
        [SETTINGS_KEY, ['audit-trail']].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      ),
  });
  const warning = generalError(save.error, []);
  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const ticked = new FormData(event.currentTarget).getAll('needsApproval');
        save.mutate([...ALWAYS, ...ticked.map(String)]);
      }}
    >
      <CheckList
        legend="Pass types that wait for your approval"
        name="needsApproval"
        choices={TYPES.toReversed().map(({ value, label }) =>
          ALWAYS.some((always) => always === value)
            ? { value, label: `${label} (always on)`, isFixed: true }
            : { value, label },
        )}
        initial={loaded.needsApproval}
      />
      <p className={styles.helper}>Applies to passes made from now on.</p>
      {warning === null ? null : <Warning>{warning}</Warning>}
      {save.isSuccess ? <Confirmation>Saved.</Confirmation> : null}
      <Button busy={save.isPending}>Save</Button>
    </form>
  );
}
