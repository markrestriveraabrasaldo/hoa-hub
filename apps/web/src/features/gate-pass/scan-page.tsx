import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type ComponentType, useEffect, useState } from 'react';
import { Button } from '../../components/button.tsx';
import { ActionArea, Columns, Paper, Screen } from '../../components/screen.tsx';
import { Note, Warning } from '../../components/slip.tsx';
import { StateMessage } from '../../components/state-message.tsx';
import { TextField } from '../../components/text-field.tsx';
import { ApiError } from '../../lib/api-client.ts';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import styles from './gate-pass.module.css';
import { CheckInForm } from './check-in-form.tsx';
import { CheckOutForm } from './check-out.tsx';
import { DUTY_KEY, type Gate } from './gates-api.ts';
import { peopleText } from './pass-words.ts';
import { QrScanner } from './qr-scanner.tsx';
import { timeOfDay } from './pass-times.ts';
import scanStyles from './scan.module.css';
import { Band, ScanResult } from './scan-result.tsx';
import {
  checkCode,
  type CheckIn,
  type CheckOut,
  codeInQr,
  type Refusal,
  REFUSAL_REASONS,
  type Scan,
} from './scans-api.ts';

/** Where a guard on duty checks passes: by camera, or by the backup code. */
export function ScanPage({
  gate,
  WayIn,
  onChangeGate,
}: {
  readonly gate: Gate;
  readonly WayIn: ComponentType<{ readonly requestKey: string }>;
  readonly onChangeGate: () => void;
}) {
  const queryClient = useQueryClient();
  const scan = useMutation({
    mutationFn: checkCode,
    // Without a connection it has to say so at once, and not wait until there is one.
    networkMode: 'always',
    // Nothing about a visitor stays on the phone longer than it shows.
    gcTime: 0,
  });
  const [decision, setDecision] = useState<Decision | null>(null);
  const reason = scan.error instanceof ApiError ? scan.error.code : null;
  useEffect(() => {
    // An admin took the guard off this gate, so they have to choose again.
    if (reason === 'not_on_duty') {
      void queryClient.invalidateQueries({ queryKey: DUTY_KEY });
    }
  }, [reason, queryClient]);

  const next = () => {
    scan.reset();
    setDecision(null);
  };
  const codeError = fieldError(scan.error, 'code');
  const isAtCamera = scan.isIdle || codeError !== undefined;

  return (
    <Screen
      title={gate.name}
      kicker="On duty"
      action={
        isAtCamera ? (
          <Button kind="secondary" onPress={onChangeGate}>
            Change gate
          </Button>
        ) : null
      }
    >
      {scan.isPending ? <output>Checking…</output> : null}
      {scan.isSuccess ? (
        <Outcome
          code={scan.variables}
          scan={decision ?? scan.data}
          decision={decision}
          WayIn={WayIn}
          onDecide={setDecision}
          onNext={next}
        />
      ) : null}
      {scan.isError && codeError === undefined ? (
        <Paper>
          {reason === 'no_connection' ? (
            <StateMessage kind="offline" title="No connection">
              Passes can’t be checked right now. Call the resident to confirm the visitor, then
              write the visit in the paper logbook.
            </StateMessage>
          ) : reason === 'scans_paused' ? (
            <StateMessage kind="waiting" title="Scanning is paused">
              {generalError(scan.error, [])}
            </StateMessage>
          ) : (
            <Warning>{generalError(scan.error, [])}</Warning>
          )}
          <ActionArea>
            {/* The same wrong code again would only count as one more. */}
            {reason === 'scans_paused' ? null : (
              <Button
                onPress={() => {
                  scan.mutate(scan.variables);
                }}
              >
                Try again
              </Button>
            )}
            <Button kind="secondary" onPress={next}>
              Scan next
            </Button>
          </ActionArea>
        </Paper>
      ) : null}
      {isAtCamera ? (
        <Columns
          first={
            <QrScanner
              onCode={(code) => {
                scan.mutate(codeInQr(code));
              }}
            />
          }
        >
          <p className={scanStyles.or}>no QR code?</p>
          <Paper>
            <CodeForm
              error={codeError}
              onCode={(code) => {
                scan.mutate(code);
              }}
            />
          </Paper>
        </Columns>
      ) : null}
    </Screen>
  );
}

type Decision = CheckIn | CheckOut | Refusal;

/** What came of a scan: the visitor may come in, is in, left, was sent away, or may not. */
function Outcome({
  code,
  scan,
  decision,
  WayIn,
  onDecide,
  onNext,
}: {
  readonly code: string | null;
  readonly scan: Scan;
  readonly decision: Decision | null;
  readonly WayIn: ComponentType<{ readonly requestKey: string }>;
  readonly onDecide: (decision: Decision) => void;
  readonly onNext: () => void;
}) {
  const { pass, result } = scan;
  if (
    pass !== null &&
    decision !== null &&
    'refusedAt' in decision &&
    decision.refusedAt !== null
  ) {
    const reason = REFUSAL_REASONS.find(({ value }) => value === decision.reason)?.label ?? '';
    return (
      <Columns
        first={
          <Band isGood={false} line={`${pass.visitorName} · ${reason}`}>
            Entry refused
          </Band>
        }
      >
        <Note>
          The resident who made the pass gets an email with the reason. Once it is solved, you can
          scan the pass again.
        </Note>
        <NextButton onNext={onNext} />
      </Columns>
    );
  }
  if (
    pass !== null &&
    decision !== null &&
    'checkedInAt' in decision &&
    decision.checkedInAt !== null
  ) {
    return (
      <Columns
        first={
          <>
            <Band isGood line={`${pass.visitorName} · ${peopleText(pass)}, every ID checked`}>
              {/* The time stays in one piece when it takes a second line. */}
              {`Checked in ${timeOfDay(decision.checkedInAt, pass.timeZone).replace(' ', '\u00A0')}`}
            </Band>
            <section aria-label="Going to" className={scanStyles.details}>
              <p className={scanStyles.idsTitle}>Tell them the way</p>
              <h2 className={scanStyles.visitor}>{pass.lotName}</h2>
              <p className={scanStyles.hint}>{pass.hoaName}</p>
            </section>
          </>
        }
      >
        <WayIn requestKey={decision.requestKey} />
        <NextButton onNext={onNext} />
      </Columns>
    );
  }
  if (
    pass !== null &&
    decision !== null &&
    'checkedOutAt' in decision &&
    decision.checkedOutAt !== null
  ) {
    return (
      <Columns
        first={
          <Band isGood line={`${pass.visitorName} · ${pass.hoaName}, ${pass.lotName}`}>
            {`Checked out ${timeOfDay(decision.checkedOutAt, pass.timeZone).replace(' ', '\u00A0')}`}
          </Band>
        }
      >
        {/* Household staff leave every day, which the resident sees in the app. */}
        {pass.type === 'staff' ? null : <Note>The resident who made the pass gets an email.</Note>}
        <NextButton onNext={onNext} />
      </Columns>
    );
  }
  if (result === 'valid' && pass !== null && code !== null) {
    return <CheckInForm code={code} scan={scan} pass={pass} onDone={onDecide} onNext={onNext} />;
  }
  return scan.inside !== null && code !== null ? (
    <CheckOutForm code={code} scan={scan} onDone={onDecide} onNext={onNext} />
  ) : (
    <Columns first={<ScanResult scan={scan} />}>
      <NextButton onNext={onNext} />
    </Columns>
  );
}

function NextButton({ onNext }: { readonly onNext: () => void }) {
  return (
    <ActionArea>
      <Button onPress={onNext}>Scan next</Button>
    </ActionArea>
  );
}

/** For a QR code that won't scan. */
function CodeForm({
  error,
  onCode,
}: {
  readonly error: string | undefined;
  readonly onCode: (code: string) => void;
}) {
  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onCode(textOf(new FormData(event.currentTarget), 'code'));
      }}
    >
      <TextField
        label="Backup code"
        name="code"
        type="text"
        autoComplete="off"
        maxLength={20}
        look="code"
        placeholder="RMPT UN2U"
        hint="The 8 letters and numbers beside the QR code."
        error={error}
      />
      <Button>Check code</Button>
    </form>
  );
}
