import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ComponentType, useState } from 'react';
import { Button } from '../../components/button.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { RadioField } from '../../components/radio-field.tsx';
import { ActionArea, Paper, Screen } from '../../components/screen.tsx';
import { Note, Warning } from '../../components/slip.tsx';
import { fieldError, generalError } from '../../lib/form.ts';
import styles from './gate-pass.module.css';
import { coverageOf, DUTY_KEY, fetchDuty, type Gate, goOnDuty } from './gates-api.ts';
import { ScanPage } from './scan-page.tsx';

/** Where a guard scans passes, after saying which gate they work at now. They do this on every phone they sign in on. */
export function GatePage({
  WayIn,
}: {
  /** The way to the lot after this check-in. The map is another feature, so the page puts it in. */
  readonly WayIn: ComponentType<{ readonly requestKey: string }>;
}) {
  const [isChanging, setIsChanging] = useState(false);
  const duty = useQuery({ queryKey: DUTY_KEY, queryFn: ({ signal }) => fetchDuty(signal) });
  const current = duty.data?.gates.find(({ id }) => id === duty.data.gateId);

  if (current !== undefined && !isChanging) {
    return (
      <ScanPage
        gate={current}
        WayIn={WayIn}
        onChangeGate={() => {
          setIsChanging(true);
        }}
      />
    );
  }
  return (
    <Screen title="Choose your gate">
      <Loaded query={duty}>
        {({ gates, gateId }) =>
          gates.length === 0 ? (
            <Note>Your admin has not put you at a gate yet. Ask them to.</Note>
          ) : (
            <Paper>
              <ChooseGate
                gates={gates}
                gateId={gateId}
                onDone={() => {
                  setIsChanging(false);
                }}
              />
            </Paper>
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
      <p className={styles.helper}>Only gates your admin put you at are listed.</p>
      {warning === null ? null : <Warning>{warning}</Warning>}
      <ActionArea>
        <Button busy={start.isPending}>Go on duty</Button>
      </ActionArea>
    </form>
  );
}
