import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { AskFirst } from '../../components/ask-first.tsx';
import { Button } from '../../components/button.tsx';
import { Sheet } from '../../components/desk.tsx';
import { Leaders } from '../../components/rows.tsx';
import { Warning } from '../../components/slip.tsx';
import { generalError } from '../../lib/form.ts';
import { ChangePassForm } from './change-pass-form.tsx';
import { dayAndTime } from './pass-times.ts';
import { cancelPass, type PassDetails, type Visit } from './passes-api.ts';
import styles from './passes.module.css';

/** More about a pass, and what the person looking can do with it. */
export function VisitSheet({ pass }: { readonly pass: PassDetails }) {
  const [doing, setDoing] = useState<'change' | 'cancel' | null>(null);
  const stop = () => {
    setDoing(null);
  };

  if (doing === 'change' && pass.changes !== 'none') {
    return (
      <Sheet title="Change pass">
        <ChangePassForm pass={pass} onDone={stop} />
      </Sheet>
    );
  }
  return (
    <Sheet title="Visit">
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
      {pass.changes === 'none' ? null : doing === 'cancel' ? (
        <Cancel pass={pass} onStop={stop} />
      ) : (
        <div className={styles.pair}>
          <Button
            kind="secondary"
            onPress={() => {
              setDoing('change');
            }}
          >
            {pass.changes === 'all' ? 'Change pass' : 'Add people'}
          </Button>
          {pass.changes === 'all' ? (
            <Button
              kind="destructive"
              onPress={() => {
                setDoing('cancel');
              }}
            >
              Cancel pass
            </Button>
          ) : null}
        </div>
      )}
    </Sheet>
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

function Cancel({ pass, onStop }: { readonly pass: PassDetails; readonly onStop: () => void }) {
  const queryClient = useQueryClient();
  const cancel = useMutation({
    mutationFn: () => cancelPass(pass.id),
    onSuccess: async () => {
      await Promise.all(
        [['passes'], ['audit-trail']].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
      onStop();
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
