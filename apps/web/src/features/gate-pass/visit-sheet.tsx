import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { AskFirst } from '../../components/ask-first.tsx';
import { Button } from '../../components/button.tsx';
import { Leaders } from '../../components/rows.tsx';
import { Warning } from '../../components/slip.tsx';
import { generalError } from '../../lib/form.ts';
import { dayAndTime } from '../../lib/dates.ts';
import { ChangePassForm } from './change-pass-form.tsx';
import { cancelPass, type PassDetails, type Visit } from './passes-api.ts';
import styles from './passes.module.css';

/** What the pass says besides the ticket, and what happened at the gates. */
export function VisitFacts({ pass }: { readonly pass: PassDetails }) {
  return (
    <>
      <h2 className={styles.opened}>The visit</h2>
      <Leaders
        items={[
          { label: 'Created', value: dayAndTime(pass.createdAt, pass.timeZone) },
          ...(pass.createdBy === null
            ? []
            : [{ label: 'Made by', value: pass.createdBy.name ?? 'Former resident' }]),
          ...(pass.plateNumber === null
            ? []
            : [{ label: 'Plate number', value: pass.plateNumber }]),
          ...(pass.note === null ? [] : [{ label: 'Note', value: pass.note }]),
          ...(pass.visits.length === 0 && pass.status === 'active'
            ? [{ label: 'Checked in', value: 'Not yet' }]
            : []),
          ...(pass.visits.length === 0 && pass.status === 'ended'
            ? [{ label: 'Checked in', value: 'Never' }]
            : []),
        ]}
      />
      {pass.visits.map((visit) => (
        <Leaders key={visit.events[0]?.at} items={visitItems(visit, pass.timeZone)} />
      ))}
    </>
  );
}

/** Changing a pass or taking it back. After check-in, only more people can be added. */
export function ChangeVisit({
  pass,
  onDone,
}: {
  readonly pass: PassDetails;
  readonly onDone: () => void;
}) {
  const isOpen = pass.changes === 'all';
  const [doing, setDoing] = useState<'change' | 'cancel' | null>(isOpen ? null : 'change');
  if (doing === 'change') {
    return (
      <>
        <h2 className={styles.opened}>{isOpen ? 'Change pass' : 'Add people'}</h2>
        <ChangePassForm pass={pass} onDone={onDone} />
      </>
    );
  }
  return (
    <>
      <h2 className={styles.opened}>Change or cancel</h2>
      {doing === 'cancel' ? (
        <Cancel
          pass={pass}
          onStop={() => {
            setDoing(null);
          }}
          onDone={onDone}
        />
      ) : (
        <>
          <Button
            kind="secondary"
            onPress={() => {
              setDoing('change');
            }}
          >
            Change pass
          </Button>
          <Button
            kind="destructive"
            onPress={() => {
              setDoing('cancel');
            }}
          >
            Cancel pass
          </Button>
        </>
      )}
    </>
  );
}

/** What happened at each gate, in order, and how it ended. */
function visitItems({ status, events }: Visit, timeZone: string) {
  return [
    ...events.map(({ kind, gate, at }) => ({
      label: `${kind === 'check_in' ? 'In' : 'Out'} at ${gate}`,
      value: dayAndTime(at, timeZone),
    })),
    ...(status === 'out'
      ? []
      : [{ label: 'Checked out', value: status === 'in' ? 'Not yet' : 'Not recorded' }]),
  ];
}

function Cancel({
  pass,
  onStop,
  onDone,
}: {
  readonly pass: PassDetails;
  readonly onStop: () => void;
  readonly onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const cancel = useMutation({
    mutationFn: () => cancelPass(pass.id),
    onSuccess: async () => {
      await Promise.all(
        [['passes'], ['audit-trail']].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
      onDone();
    },
  });
  const warning = generalError(cancel.error, []);
  return (
    <>
      {warning === null ? null : <Warning>{warning}</Warning>}
      <AskFirst
        question={`Cancel the pass of ${pass.visitorName}? The guard will not let them in with it, and you can’t undo this.`}
        yes="Cancel pass"
        no="Keep it"
        busy={cancel.isPending}
        onYes={() => {
          cancel.mutate();
        }}
        onNo={onStop}
      />
    </>
  );
}
