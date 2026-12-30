import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ComponentType, useState } from 'react';
import { Arrow } from '../../components/arrow.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Screen } from '../../components/screen.tsx';
import { Note, Warning } from '../../components/slip.tsx';
import { generalError } from '../../lib/form.ts';
import { GateDrawing } from '../../components/gate-drawing.tsx';
import gateStyles from './gate-list.module.css';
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
    <Screen title="Which gate are you at?">
      <Loaded query={duty}>
        {({ gates, gateId }) =>
          gates.length === 0 ? (
            <Note>Your admin has not put you at a gate yet. Ask them to.</Note>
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
  /** Where they are on duty now. */
  readonly gateId: number | null;
  readonly onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const start = useMutation({
    mutationFn: goOnDuty,
    // An admin may have changed the gates since, so load them again either way.
    onSettled: () => queryClient.invalidateQueries({ queryKey: DUTY_KEY }),
    onSuccess: onDone,
  });
  const warning = generalError(start.error, []);

  return (
    <>
      <p className={styles.intro}>Press it to go on duty. You can only scan passes there.</p>
      {warning === null ? null : <Warning>{warning}</Warning>}
      <ul aria-label="Your gates" className={`${gateStyles.gates} ${gateStyles.choose}`}>
        {gates.map((gate) => (
          <li key={gate.id}>
            <button
              type="button"
              aria-current={gate.id === gateId}
              aria-disabled={start.isPending}
              className={[
                gateStyles.gate,
                gateStyles.press,
                gate.id === (start.isPending ? start.variables : gateId) && gateStyles.picked,
              ]
                .filter(Boolean)
                .join(' ')}
              onClick={() => {
                if (!start.isPending) {
                  start.mutate(gate.id);
                }
              }}
            >
              <GateDrawing />
              <span className={gateStyles.about}>
                <span className={gateStyles.head}>
                  <span className={gateStyles.name}>{gate.name}</span>
                  <Arrow points="on" />
                </span>{' '}
                <span className={gateStyles.line}>{coverageOf(gate)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className={styles.helper}>Only gates your admin put you at are listed.</p>
    </>
  );
}
