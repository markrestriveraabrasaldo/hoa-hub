import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { AskFirst } from '../../components/ask-first.tsx';
import { Button } from '../../components/button.tsx';
import { useSayDone } from '../../components/done-slip.tsx';
import { Leaders, Pager } from '../../components/rows.tsx';
import { Warning } from '../../components/slip.tsx';
import { dayAndTime, shortDay, wallClock } from '../../lib/dates.ts';
import { generalError } from '../../lib/form.ts';
import { timeOfDay } from './pass-times.ts';
import { cancelPass, type PassDetails, pausePass, type Visit } from './passes-api.ts';
import styles from './passes.module.css';

const DAYS_SHOWN = 10;

/** The days household staff came, the last one first, with when they came in and left. */
export function DaysTheyCame({ pass }: { readonly pass: PassDetails }) {
  const [page, setPage] = useState(1);
  const { visits, timeZone } = pass;
  const shown = visits.toReversed().slice((page - 1) * DAYS_SHOWN, page * DAYS_SHOWN);
  return (
    <>
      <h2 className={styles.opened}>Days they came</h2>
      {visits.length === 0 ? (
        <p className={styles.intro}>Each day shows here once a guard lets them in.</p>
      ) : (
        <Leaders items={shown.map((visit) => dayItem(visit, timeZone))} />
      )}
      <Pager page={page} pageSize={DAYS_SHOWN} total={visits.length} onPage={setPage} />
      <Leaders
        items={[
          { label: 'Created', value: dayAndTime(pass.createdAt, timeZone) },
          ...(pass.createdBy === null
            ? []
            : [{ label: 'Made by', value: pass.createdBy.name ?? 'Former resident' }]),
        ]}
      />
    </>
  );
}

function dayItem({ status, events }: Visit, timeZone: string) {
  const cameIn = events.find(({ kind }) => kind === 'check_in')?.at ?? '';
  const left = events.findLast(({ kind }) => kind === 'check_out')?.at;
  const dayOf = (at: string) => wallClock(new Date(at), timeZone).slice(0, 10);
  const out =
    status === 'in'
      ? 'still in'
      : status !== 'out' || left === undefined
        ? 'not recorded'
        : dayOf(left) === dayOf(cameIn)
          ? timeOfDay(left, timeZone)
          : dayAndTime(left, timeZone);
  return {
    label: shortDay(new Date(cameIn), timeZone),
    value: `${timeOfDay(cameIn, timeZone)} to ${out}`,
  };
}

/** Pausing a pass for household staff, and stopping it for good. An admin can only stop it. */
export function PauseOrStop({
  pass,
  onDone,
}: {
  readonly pass: PassDetails;
  readonly onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const sayDone = useSayDone();
  const [isAsking, setIsAsking] = useState(false);
  const isPaused = pass.pausedAt !== null;
  const canPause = pass.changes === 'pause_or_stop' && pass.status === 'active';
  const act = useMutation({
    mutationFn: async (what: 'pause' | 'resume' | 'stop') => {
      await (what === 'stop' ? cancelPass(pass.id) : pausePass(pass.id, what === 'pause'));
      return what;
    },
    onSuccess: async (what) => {
      await Promise.all(
        [['passes'], ['audit-trail']].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
      sayDone(DONE[what]);
      onDone();
    },
  });
  const warning = generalError(act.error, []);
  const title = canPause ? 'Pause or stop' : 'Stop this pass';
  return (
    <>
      <h2 className={styles.opened}>{title}</h2>
      {warning === null ? null : <Warning>{warning}</Warning>}
      {isAsking ? (
        <AskFirst
          question={`Stop the pass of ${pass.visitorName}? The guard will not let them in with it, and you can’t undo this.`}
          yes="Stop pass"
          no="Keep it"
          busy={act.isPending}
          onYes={() => {
            act.mutate('stop');
          }}
          onNo={() => {
            setIsAsking(false);
          }}
        />
      ) : (
        <>
          {canPause ? (
            <>
              <p className={styles.helper}>
                {isPaused
                  ? 'The guard lets nobody in with this pass until you turn it on again.'
                  : 'Pause it while they are away. The same QR code works again after that.'}
              </p>
              <Button
                kind="secondary"
                busy={act.isPending}
                onPress={() => {
                  act.mutate(isPaused ? 'resume' : 'pause');
                }}
              >
                {isPaused ? 'Turn on again' : 'Pause pass'}
              </Button>
            </>
          ) : null}
          <p className={styles.helper}>Stop it when they no longer work there.</p>
          <Button
            kind="destructive"
            onPress={() => {
              setIsAsking(true);
            }}
          >
            Stop pass
          </Button>
        </>
      )}
    </>
  );
}

const DONE = {
  pause: 'The pass is paused.',
  resume: 'The pass works again.',
  stop: 'The pass is stopped.',
};
