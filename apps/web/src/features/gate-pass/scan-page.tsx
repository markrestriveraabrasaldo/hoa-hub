import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Button } from '../../components/button.tsx';
import { ActionArea, Screen } from '../../components/screen.tsx';
import { Warning } from '../../components/slip.tsx';
import { StateMessage } from '../../components/state-message.tsx';
import { TextField } from '../../components/text-field.tsx';
import { ApiError } from '../../lib/api-client.ts';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import styles from './gate-pass.module.css';
import { DUTY_KEY, type Gate } from './gates-api.ts';
import { QrScanner } from './qr-scanner.tsx';
import { ScanResult } from './scan-result.tsx';
import { checkCode, checkQrCode } from './scans-api.ts';

/** Where a guard on duty checks passes: by camera, or by the backup code. */
export function ScanPage({
  gate,
  onChangeGate,
}: {
  readonly gate: Gate;
  readonly onChangeGate: () => void;
}) {
  const queryClient = useQueryClient();
  const scan = useMutation({
    mutationFn: ({ code, isTyped }: { readonly code: string; readonly isTyped: boolean }) =>
      isTyped ? checkCode(code) : checkQrCode(code),
    // Without a connection it has to say so at once, and not wait until there is one.
    networkMode: 'always',
    // Nothing about a visitor stays on the phone longer than it shows.
    gcTime: 0,
  });
  const reason = scan.error instanceof ApiError ? scan.error.code : null;
  useEffect(() => {
    // An admin took the guard off this gate, so they have to choose again.
    if (reason === 'not_on_duty') {
      void queryClient.invalidateQueries({ queryKey: DUTY_KEY });
    }
  }, [reason, queryClient]);

  const next = () => {
    scan.reset();
  };
  const codeError = fieldError(scan.error, 'code');

  return (
    <Screen title={gate.name} kicker="On duty">
      {scan.isPending ? <output>Checking…</output> : null}
      {scan.isSuccess ? (
        <>
          <ScanResult scan={scan.data} />
          <ActionArea>
            <Button onPress={next}>Scan next</Button>
          </ActionArea>
        </>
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
              scan.mutate({ code, isTyped: false });
            }}
          />
          <CodeForm
            error={codeError}
            onCode={(code) => {
              scan.mutate({ code, isTyped: true });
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
