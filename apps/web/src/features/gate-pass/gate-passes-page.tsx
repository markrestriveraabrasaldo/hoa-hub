import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../components/button.tsx';
import { useSayDone } from '../../components/done-slip.tsx';
import { CheckList } from '../../components/check-list.tsx';
import { DeskPage, Sheet, Sheets } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { ReasonForm } from '../../components/reason-form.tsx';
import { Pager, Row, Rows } from '../../components/rows.tsx';
import { Confirmation, Warning } from '../../components/slip.tsx';
import { IndexTabs } from '../../components/tabs.tsx';
import { generalError } from '../../lib/form.ts';
import { PAGE_SIZE } from '../../lib/paging.ts';
import { timesText } from './pass-times.ts';
import { peopleText, TYPES, typeName } from './pass-words.ts';
import {
  approvePass,
  changePassSettings,
  fetchPassSettings,
  fetchWaitingPasses,
  type PassSettings,
  rejectPass,
  type WaitingPass,
} from './passes-api.ts';
import { LotsSheet } from './lots-sheet.tsx';
import styles from './passes.module.css';

const WAITING_KEY = ['passes', 'waiting'];
const SETTINGS_KEY = ['pass-settings'];

export const PASS_TABS = [
  { to: '/gate-passes', label: 'Approvals' },
  { to: '/gate-passes/log', label: 'Gate log' },
];

/** The passes that wait for an HOA Admin, and which types have to. */
export function GatePassesPage() {
  const settings = useQuery({
    queryKey: SETTINGS_KEY,
    queryFn: ({ signal }) => fetchPassSettings(signal),
  });
  return (
    <DeskPage
      title="Gate passes"
      summary="Approve a pass before it starts. One that nobody approved in time can’t be used."
    >
      <IndexTabs label="Gate passes" tabs={PASS_TABS} />
      <Sheets>
        <Waiting />
        <div className={styles.form}>
          <LotsSheet />
          <Sheet title="Gate pass approval">
            <Loaded query={settings}>{(loaded) => <SettingsForm loaded={loaded} />}</Loaded>
          </Sheet>
        </div>
      </Sheets>
    </DeskPage>
  );
}

function Waiting() {
  const [page, setPage] = useState(1);
  const waiting = useQuery({
    queryKey: [...WAITING_KEY, page],
    queryFn: ({ signal }) => fetchWaitingPasses(page, signal),
    placeholderData: keepPreviousData,
  });

  return (
    <Sheet title="Waiting for you">
      <Loaded query={waiting}>
        {({ items, total, timeZone }) => (
          <>
            {total === 0 ? <p className={styles.intro}>No passes are waiting.</p> : null}
            <Rows label="Passes to approve">
              {items.map((pass) => (
                <WaitingRow key={pass.id} pass={pass} timeZone={timeZone} />
              ))}
            </Rows>
            <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
          </>
        )}
      </Loaded>
    </Sheet>
  );
}

function WaitingRow({ pass, timeZone }: { readonly pass: WaitingPass; readonly timeZone: string }) {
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
    },
  });
  const reject = useMutation({
    mutationFn: rejectPass,
    onSettled,
    onSuccess: () => {
      sayDone(`The pass of ${pass.visitorName} is rejected. The members of the lot can see why.`);
    },
  });
  const warning = generalError(approve.error, []);
  const about = [
    typeName(pass),
    pass.lot.name,
    pass.createdBy ?? 'Former resident',
    timesText({ ...pass, timeZone }),
    pass.multiDay ? 'one entry a day' : null,
    peopleText(pass),
    pass.plateNumber === null ? null : `plate ${pass.plateNumber}`,
  ].filter((part) => part !== null);

  return (
    <Row
      title={pass.visitorName}
      line={about.join(' · ')}
      below={
        rejecting ? (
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
                label={`Approve ${pass.visitorName}`}
                busy={approve.isPending}
                onPress={() => {
                  approve.mutate(pass.id);
                }}
              >
                Approve
              </Button>
              <Button
                kind="destructive"
                label={`Reject ${pass.visitorName}`}
                busy={approve.isPending}
                onPress={() => {
                  setRejecting(true);
                }}
              >
                Reject
              </Button>
            </div>
          </>
        )
      }
    >
      {pass.note === null ? null : <p className={styles.note}>{pass.note}</p>}
    </Row>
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
        save.mutate(['construction', ...ticked.map(String)]);
      }}
    >
      <CheckList
        legend="Pass types that wait for your approval"
        name="needsApproval"
        choices={TYPES.toReversed().map(({ value, label }) =>
          value === 'construction'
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
