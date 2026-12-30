import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../components/button.tsx';
import { ActionArea, Columns } from '../../components/screen.tsx';
import { Note, Warning } from '../../components/slip.tsx';
import { dayAndTime } from '../../lib/dates.ts';
import { notSavedText } from './gate-problems.ts';
import { ScanResult } from './scan-result.tsx';
import { type CheckOut, type Scan, sendCheckOut } from './scans-api.ts';

/** One check-out, sent as often as it takes. */
export function useCheckOut(code: string, onDone: (decision: CheckOut) => void) {
  const [requestKey] = useState(() => crypto.randomUUID());
  const { mutate, isPending, error } = useMutation({
    mutationFn: sendCheckOut,
    networkMode: 'always',
    gcTime: 0,
    onSuccess: onDone,
  });
  return {
    isPending,
    error,
    send: () => {
      mutate({ code, requestKey });
    },
  };
}

/** Where and when the visitor came in, for a guard who sees them leave. */
export function LeavingNote({
  scan,
  error,
}: {
  readonly scan: Scan;
  readonly error: Error | null;
}) {
  const { inside, pass } = scan;
  return (
    <>
      {inside === null || pass === null ? null : (
        <Note>
          {`Checked in at ${inside.gate}, ${dayAndTime(inside.at, pass.timeZone)}. If they are leaving now, check them out.`}
        </Note>
      )}
      {error === null ? null : <Warning>{notSavedText(error)}</Warning>}
    </>
  );
}

/** A pass that lets nobody in here any more, with its visitor still inside. */
export function CheckOutForm({
  code,
  scan,
  onDone,
  onNext,
}: {
  /** What was scanned or typed. */
  readonly code: string;
  readonly scan: Scan;
  readonly onDone: (decision: CheckOut) => void;
  readonly onNext: () => void;
}) {
  const checkOut = useCheckOut(code, onDone);
  return (
    <Columns first={<ScanResult scan={scan} />}>
      <LeavingNote scan={scan} error={checkOut.error} />
      <ActionArea>
        <Button busy={checkOut.isPending} onPress={checkOut.send}>
          Check out
        </Button>
        <Button kind="secondary" onPress={onNext}>
          Scan next
        </Button>
      </ActionArea>
    </Columns>
  );
}
