import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type ComponentType, useEffect, useState } from 'react';
import { Button } from '../../components/button.tsx';
import { Leaders } from '../../components/rows.tsx';
import { ActionArea, Screen } from '../../components/screen.tsx';
import { Warning } from '../../components/slip.tsx';
import { StateMessage } from '../../components/state-message.tsx';
import { TextField } from '../../components/text-field.tsx';
import { ApiError } from '../../lib/api-client.ts';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import styles from './gate-pass.module.css';
import { CheckInForm } from './check-in-form.tsx';
import { DUTY_KEY, type Gate } from './gates-api.ts';
import { peopleText } from './pass-words.ts';
import { QrScanner } from './qr-scanner.tsx';
import { timeOfDay } from './pass-times.ts';
import scanStyles from './scan.module.css';
import { BigStamp, ScanResult } from './scan-result.tsx';
import { checkCode, type CheckIn, codeInQr, type Scan } from './scans-api.ts';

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
  const [checkIn, setCheckIn] = useState<CheckIn | null>(null);
  const reason = scan.error instanceof ApiError ? scan.error.code : null;
  useEffect(() => {
    // An admin took the guard off this gate, so they have to choose again.
    if (reason === 'not_on_duty') {
      void queryClient.invalidateQueries({ queryKey: DUTY_KEY });
    }
  }, [reason, queryClient]);

  const next = () => {
    scan.reset();
    setCheckIn(null);
  };
  const codeError = fieldError(scan.error, 'code');

  return (
    <Screen title={gate.name} kicker="On duty">
      {scan.isPending ? <output>Checking…</output> : null}
      {scan.isSuccess ? (
        <Outcome
          code={scan.variables}
          scan={checkIn ?? scan.data}
          checkIn={checkIn}
          WayIn={WayIn}
          onCheckIn={setCheckIn}
          onNext={next}
        />
      ) : null}
      {scan.isError && codeError === undefined ? (
        <>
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
        </>
      ) : null}
      {scan.isIdle || codeError !== undefined ? (
        <>
          <QrScanner
            onCode={(code) => {
              scan.mutate(codeInQr(code));
            }}
          />
          <CodeForm
            error={codeError}
            onCode={(code) => {
              scan.mutate(code);
            }}
          />
          <ActionArea>
            <Button kind="secondary" onPress={onChangeGate}>
              Change gate
            </Button>
          </ActionArea>
        </>
      ) : null}
    </Screen>
  );
}

/** What came of a scan: the visitor may come in, is in, or may not. */
function Outcome({
  code,
  scan,
  checkIn,
  WayIn,
  onCheckIn,
  onNext,
}: {
  readonly code: string | null;
  readonly scan: Scan;
  readonly checkIn: CheckIn | null;
  readonly WayIn: ComponentType<{ readonly requestKey: string }>;
  readonly onCheckIn: (checkIn: CheckIn) => void;
  readonly onNext: () => void;
}) {
  const { pass, result } = scan;
  const checkedInAt = checkIn?.checkedInAt ?? null;
  if (pass !== null && checkIn !== null && checkedInAt !== null) {
    return (
      <>
        <BigStamp isGood line={`${pass.visitorName} · ${peopleText(pass)}, every ID checked`}>
          {/* The time stays in one piece when it takes a second line. */}
          {`Checked in ${timeOfDay(checkedInAt, pass.timeZone).replace(' ', '\u00A0')}`}
        </BigStamp>
        <section aria-label="Going to" className={scanStyles.details}>
          <Leaders items={[{ label: 'Going to', value: `${pass.hoaName} · ${pass.lotName}` }]} />
        </section>
        <WayIn requestKey={checkIn.requestKey} />
        <NextButton onNext={onNext} />
      </>
    );
  }
  return (
    <>
      <ScanResult scan={scan} />
      {result === 'valid' && pass !== null && code !== null ? (
        <CheckInForm code={code} pass={pass} onDone={onCheckIn} onNext={onNext} />
      ) : (
        <NextButton onNext={onNext} />
      )}
    </>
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
        hint="The 8 letters and numbers beside the QR code."
        error={error}
      />
      <Button>Check code</Button>
    </form>
  );
}
