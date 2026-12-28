import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../components/button.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { RadioField } from '../../components/radio-field.tsx';
import { ActionArea, Screen } from '../../components/screen.tsx';
import { Note, Warning } from '../../components/slip.tsx';
import { fieldError, generalError } from '../../lib/form.ts';
import styles from './gate-pass.module.css';
import { coverageOf, fetchDuty, type Gate, goOnDuty } from './gates-api.ts';

const DUTY_KEY = ['gate-duty'];

/** Where a guard says which gate they work at now. They do this on every phone they sign in on. */
export function GatePage() {
  const [isChanging, setIsChanging] = useState(false);
  const duty = useQuery({ queryKey: DUTY_KEY, queryFn: ({ signal }) => fetchDuty(signal) });
  const current = duty.data?.gates.find(({ id }) => id === duty.data.gateId);

  if (current !== undefined && !isChanging) {
    return (
      <Screen title="Your gate" kicker="On duty">
        <p className={styles.gate}>{current.name}</p>
        <p className={styles.intro}>{coverageOf(current)}</p>
        <ActionArea>
          <Button
            kind="secondary"
            onPress={() => {
              setIsChanging(true);
            }}
          >
            Change gate
          </Button>
        </ActionArea>
      </Screen>
    );
  }
  return (
    <Screen title="Choose your gate">
      <Loaded query={duty}>
        {({ gates, gateId }) =>
          gates.length === 0 ? (
            <Note>Your HOA Admin has not put you at a gate yet. Ask them to.</Note>
          ) : (
            <ChooseGate
              gates={gates}
              gateId={gateId}
              onDone={() => {
                setIsChanging(false);
              }}
            />
          )
        }
      </Loaded>
    </Screen>
  );
}

function ChooseGate({
  gates,
  gateId,
  onDone,
}: {
  readonly gates: readonly Gate[];
  readonly gateId: number | null;
  readonly onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState(gateId ?? undefined);
  const start = useMutation({
    mutationFn: goOnDuty,
    // An admin may have changed the gates since, so load them again either way.
    onSettled: () => queryClient.invalidateQueries({ queryKey: DUTY_KEY }),
    onSuccess: onDone,
  });
  const warning = generalError(start.error, ['gateId']);

  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        start.mutate(picked);
      }}
    >
      <p className={styles.intro}>
        Pick the gate you are on duty at. You can only scan passes there.
      </p>
      <RadioField
        legend="Your gates"
        name="gateId"
        look="list"
        choices={gates.map((gate) => ({
          value: String(gate.id),
          label: gate.name,
          line: coverageOf(gate),
        }))}
        picked={picked === undefined ? undefined : String(picked)}
        onPick={(value) => {
          setPicked(Number(value));
        }}
        error={fieldError(start.error, 'gateId')}
      />
      <p className={styles.helper}>Only gates your HOA Admin put you at are listed.</p>
      {warning === null ? null : <Warning>{warning}</Warning>}
      <ActionArea>
        <Button busy={start.isPending}>Go on duty</Button>
      </ActionArea>
    </form>
  );
}
