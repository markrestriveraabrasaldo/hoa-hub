import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Arrow } from '../../components/arrow.tsx';
import { Button } from '../../components/button.tsx';
import { ChoiceSheet } from '../../components/choice-sheet.tsx';
import { Columns } from '../../components/screen.tsx';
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
  const left = people - idTypes.length;
  const missing =
    left === 0 ? 'match the name' : left === 1 ? '1 ID left' : `${String(left)} IDs left`;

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
        <h2 className={styles.idsTitle}>Check an ID for each person</h2>
        {chosen.map((type, index) => (
          // The people have no names here, only their place in the row.
          <Person
            key={index}
            number={index + 1}
            type={type}
            onPick={(next) => {
              setChosen(chosen.with(index, next));
            }}
          />
        ))}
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
      </section>
      <p className={styles.hint}>
        We save the ID type only, never the number or a photo. More people than on the pass? Ask the
        resident to raise the number, then scan again.
      </p>
      {checkIn.isError ? <Warning>{notSavedText(checkIn.error)}</Warning> : null}
      <div className={styles.decide}>
        <div className={styles.pair}>
          <Button
            kind="destructive"
            label="Refuse entry"
            onPress={() => {
              setIsRefusing(true);
            }}
          >
            Refuse
          </Button>
          <Button
            isOff={!isReady}
            busy={checkIn.isPending}
            onPress={() => {
              checkIn.mutate({ code, idTypes, requestKey });
            }}
          >
            {isReady ? 'Check in' : `Check in: ${missing}`}
          </Button>
        </div>
      </div>
      <div className={styles.more}>
        {scan.inside === null ? null : (
          <Button kind="secondary" busy={checkOut.isPending} onPress={checkOut.send}>
            Check out
          </Button>
        )}
        <Button kind="secondary" onPress={onNext}>
          Scan next
        </Button>
      </div>
    </Columns>
  );
}

/** One person of the visit. Pressing it asks which ID they showed. */
function Person({
  number,
  type,
  onPick,
}: {
  readonly number: number;
  readonly type: IdType | undefined;
  readonly onPick: (type: IdType) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const label = ID_TYPES.find(({ value }) => value === type)?.label;
  return (
    <>
      <button
        ref={opener}
        type="button"
        aria-haspopup="dialog"
        className={styles.person}
        onClick={() => {
          setIsOpen(true);
        }}
      >
        <span
          aria-hidden="true"
          className={label === undefined ? styles.number : `${styles.number} ${styles.checked}`}
        >
          {label === undefined ? (
            number
          ) : (
            <svg width="22" height="22" viewBox="0 0 24 24">
              <path d="M5 12l5 5 9-10" />
            </svg>
          )}
        </span>
        <span>
          <b>Person {number}</b> <small>{label ?? 'Pick the ID they showed'}</small>
        </span>
        <Arrow points="on" />
      </button>
      {isOpen ? (
        <ChoiceSheet
          title={`Person ${String(number)}: which ID?`}
          choices={ID_TYPES}
          picked={type}
          hint="We save only the type of ID, never the number or a photo."
          by={opener}
          onPick={onPick}
          onClose={() => {
            setIsOpen(false);
          }}
        />
      ) : null}
    </>
  );
}
