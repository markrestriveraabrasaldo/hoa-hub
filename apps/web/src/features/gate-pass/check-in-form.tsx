import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../components/button.tsx';
import { ChoiceField } from '../../components/choice-field.tsx';
import { ActionArea } from '../../components/screen.tsx';
import { Warning } from '../../components/slip.tsx';
import { ApiError } from '../../lib/api-client.ts';
import styles from './scan.module.css';
import { type CheckIn, type IdType, type Scan, sendCheckIn } from './scans-api.ts';

const ID_TYPES: readonly { readonly value: IdType; readonly label: string }[] = [
  { value: 'drivers_license', label: 'Driver’s license' },
  { value: 'national_id', label: 'National ID' },
  { value: 'passport', label: 'Passport' },
  { value: 'company_id', label: 'Company ID' },
  { value: 'other', label: 'Other' },
];

/** The guard looks at an ID of every person, and then lets them in. */
export function CheckInForm({
  code,
  pass: { visitorName, people },
  onDone,
  onNext,
}: {
  /** What was scanned or typed. */
  readonly code: string;
  readonly pass: NonNullable<Scan['pass']>;
  readonly onDone: (checkIn: CheckIn) => void;
  readonly onNext: () => void;
}) {
  const [requestKey] = useState(() => crypto.randomUUID());
  const [chosen, setChosen] = useState<readonly (IdType | undefined)[]>(() =>
    Array.from({ length: people }, () => undefined),
  );
  const [isSameName, setIsSameName] = useState(false);
  const checkIn = useMutation({
    mutationFn: sendCheckIn,
    networkMode: 'always',
    gcTime: 0,
    onSuccess: onDone,
  });
  const idTypes = chosen.filter((type) => type !== undefined);
  const isReady = idTypes.length === people && isSameName;

  return (
    <>
      <section aria-label="ID check" className={styles.ids}>
        <div className={styles.idsHead}>
          <h2 className={styles.idsTitle}>ID check</h2>
          <output>
            {idTypes.length} of {people} done
          </output>
        </div>
        {chosen.map((_, index) => {
          const person = `Person ${String(index + 1)}`;
          return (
            // The people have no names here, only their place in the row.
            <div key={index} className={styles.person}>
              <ChoiceField
                label={`${person}: ID type`}
                name={`id-${String(index)}`}
                choices={[{ value: '', label: 'Choose ID type' }, ...ID_TYPES]}
                onPick={(value) => {
                  setChosen(
                    chosen.with(index, ID_TYPES.find((type) => type.value === value)?.value),
                  );
                }}
              />
              {index === 0 ? (
                <label className={styles.tick}>
                  <input
                    type="checkbox"
                    checked={isSameName}
                    onChange={(event) => {
                      setIsSameName(event.target.checked);
                    }}
                  />
                  <span>The name on the ID is {visitorName}</span>
                </label>
              ) : null}
            </div>
          );
        })}
        <p className={styles.hint}>
          We save the ID type only, never the number or a photo. More people than on the pass? Ask
          the resident to raise the number, then scan again.
        </p>
      </section>
      {checkIn.isError ? <Warning>{problemOf(checkIn.error)}</Warning> : null}
      <ActionArea>
        <Button
          isOff={!isReady}
          busy={checkIn.isPending}
          onPress={() => {
            checkIn.mutate({ code, idTypes, requestKey });
          }}
        >
          {isReady ? 'Check in' : 'Check in · check every ID first'}
        </Button>
        <Button kind="secondary" onPress={onNext}>
          Scan next
        </Button>
      </ActionArea>
    </>
  );
}

/** Reasons that trying again does not change. Anything else is a failure on the way. */
const FINAL = ['id_checks_incomplete', 'not_on_duty', 'scans_paused'];

/** Without an answer it may have been saved or not. Trying again is safe either way. */
function problemOf(error: Error): string {
  return error instanceof ApiError && FINAL.includes(error.code)
    ? error.message
    : 'Not saved, try again.';
}
