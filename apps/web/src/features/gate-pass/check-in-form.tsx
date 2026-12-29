import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../components/button.tsx';
import { ChoiceField } from '../../components/choice-field.tsx';
import { ActionArea, Columns } from '../../components/screen.tsx';
import { Warning } from '../../components/slip.tsx';
import { LeavingNote, useCheckOut } from './check-out.tsx';
import { notSavedText } from './gate-problems.ts';
import { RefuseForm } from './refuse-form.tsx';
import { ScanResult } from './scan-result.tsx';
import styles from './scan.module.css';
import {
  type CheckIn,
  type CheckOut,
  type IdType,
  type Refusal,
  type Scan,
  sendCheckIn,
} from './scans-api.ts';

const ID_TYPES: readonly { readonly value: IdType; readonly label: string }[] = [
  { value: 'drivers_license', label: 'Driver’s license' },
  { value: 'national_id', label: 'National ID' },
  { value: 'passport', label: 'Passport' },
  { value: 'company_id', label: 'Company ID' },
  { value: 'other', label: 'Other' },
];

/** A valid pass: the guard looks at an ID of every person, and then lets them in or sends them away. */
export function CheckInForm({
  code,
  scan,
  pass,
  onDone,
  onNext,
}: {
  /** What was scanned or typed. */
  readonly code: string;
  readonly scan: Scan;
  readonly pass: NonNullable<Scan['pass']>;
  readonly onDone: (decision: CheckIn | CheckOut | Refusal) => void;
  readonly onNext: () => void;
}) {
  const { visitorName, people } = pass;
  const [isRefusing, setIsRefusing] = useState(false);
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
  // They came on an earlier day of the pass, and nobody checked them out.
  const checkOut = useCheckOut(code, onDone);
  const idTypes = chosen.filter((type) => type !== undefined);
  const isReady = idTypes.length === people && isSameName;

  if (isRefusing) {
    return (
      <RefuseForm
        code={code}
        pass={pass}
        onDone={onDone}
        onBack={() => {
          setIsRefusing(false);
        }}
      />
    );
  }
  return (
    <Columns
      first={
        <>
          <ScanResult scan={scan} />
          <LeavingNote scan={scan} error={checkOut.error} />
        </>
      }
    >
      <section aria-label="ID check" className={styles.ids}>
        <div className={styles.idsHead}>
          <h2 className={styles.idsTitle}>ID check</h2>
          <output>
            {idTypes.length} of {people} done
          </output>
        </div>
        {chosen.map((type, index) => {
          const person = `Person ${String(index + 1)}`;
          return (
            // The people have no names here, only their place in the row.
            <div key={index} className={styles.person}>
              <ChoiceField
                label={`${person}: ID type`}
                name={`id-${String(index)}`}
                choices={[{ value: '', label: 'Choose ID type' }, ...ID_TYPES]}
                // What was picked is still there after going back from refusing.
                initial={type ?? ''}
                onPick={(value) => {
                  setChosen(
                    chosen.with(index, ID_TYPES.find((idType) => idType.value === value)?.value),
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
      {checkIn.isError ? <Warning>{notSavedText(checkIn.error)}</Warning> : null}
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
        <Button
          kind="destructive"
          onPress={() => {
            setIsRefusing(true);
          }}
        >
          Refuse entry
        </Button>
        {scan.inside === null ? null : (
          <Button kind="secondary" busy={checkOut.isPending} onPress={checkOut.send}>
            Check out
          </Button>
        )}
        <Button kind="secondary" onPress={onNext}>
          Scan next
        </Button>
      </ActionArea>
    </Columns>
  );
}
