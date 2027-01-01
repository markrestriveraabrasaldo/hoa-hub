import { useQuery } from '@tanstack/react-query';
import { type RefObject, useCallback, useRef, useState } from 'react';
import { Arrow } from '../../components/arrow.tsx';
import { AskFirst } from '../../components/ask-first.tsx';
import { Button } from '../../components/button.tsx';
import { HoaBar, Plate } from '../../components/hoa-bar.tsx';
import { PickerSheet } from '../../components/picker-sheet.tsx';
import { Warning } from '../../components/slip.tsx';
import { generalError } from '../../lib/form.ts';
import { hasTyped } from '../../lib/typed-in.ts';
import type { Me, OwnPlace } from './auth-api.ts';
import styles from './hoa-switcher.module.css';
import { roleLine, useChangeHoa } from './open-hoa.ts';
import { meQuery } from './use-me.ts';

/** Someone with one HOA has nothing to change, and the app looks as it always did. */
export function hasSeveralHoas(me: Me | undefined): boolean {
  return (me?.places.length ?? 0) > 1;
}

/** The bar with the HOA that is open, and the list of all of them (`auth/second-hoa`). */
export function HoaSwitcher() {
  const { data: me } = useQuery(meQuery);
  const [isOpen, setIsOpen] = useState(false);
  const { reset } = useChangeHoa();
  const button = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => {
    setIsOpen(false);
  }, []);
  const places = me?.places ?? [];
  const open = places.find(({ hoaId }) => hoaId === me?.membership?.hoaId);
  if (open === undefined) {
    return null;
  }
  const others = places.filter((place) => place !== open && place.status === 'active');
  // The one with the most news, when there is more than one.
  const [other] = others.toSorted((a, b) => (b.newThings ?? 0) - (a.newThings ?? 0));
  return (
    <>
      <HoaBar
        name={open.hoaName}
        line={roleLine(open)}
        other={
          other === undefined
            ? null
            : {
                name: other.hoaName,
                newThings: others.reduce((sum, { newThings }) => sum + (newThings ?? 0), 0),
              }
        }
        isOpen={isOpen}
        button={button}
        onPress={() => {
          reset();
          setIsOpen(true);
        }}
      />
      {isOpen ? <HoaList open={open} places={places} by={button} onClose={close} /> : null}
    </>
  );
}

function HoaList({
  open,
  places,
  by,
  onClose,
}: {
  readonly open: OwnPlace;
  readonly places: readonly OwnPlace[];
  readonly by: RefObject<HTMLButtonElement | null>;
  readonly onClose: () => void;
}) {
  const { change, changingTo, error } = useChangeHoa();
  // What would be lost is asked about before anything is changed.
  const [asked, setAsked] = useState<OwnPlace | null>(null);
  const warning = generalError(error, []);

  return (
    <PickerSheet label="Your HOAs" by={by} isPaper onClose={onClose}>
      <div>
        <h2 className={styles.title}>Your HOAs</h2>
        <p className={styles.sub}>Press one to open it</p>
      </div>
      {warning === null ? null : (
        <Warning>
          {warning} You are still in {open.hoaName}.
        </Warning>
      )}
      <ul className={styles.list}>
        {places.map((place) => (
          <li key={place.hoaId}>
            {place === open ? (
              <div aria-current="true" className={`${styles.card} ${styles.open}`}>
                <Plate name={place.hoaName} look="filled" />
                <Words place={place} />
                <span className={styles.stamp}>Open</span>
              </div>
            ) : place.status === 'waiting' ? (
              <div className={`${styles.card} ${styles.waiting}`}>
                <Plate name={place.hoaName} look="dashed" />
                <Words place={place} />
                <span className={styles.stamp}>Waiting</span>
              </div>
            ) : (
              <button
                type="button"
                className={styles.card}
                disabled={changingTo !== null}
                aria-busy={changingTo === place.hoaId}
                onClick={() => {
                  if (hasTyped()) {
                    setAsked(place);
                  } else {
                    change(place);
                  }
                }}
              >
                <Plate name={place.hoaName} />
                <Words place={place} isOpening={changingTo === place.hoaId} />
                <Arrow points="on" />
              </button>
            )}
          </li>
        ))}
      </ul>
      {asked === null ? (
        <>
          <p className={styles.hint}>To add another HOA, open the join link it gives you.</p>
          <Button kind="secondary" onPress={onClose}>
            Close
          </Button>
        </>
      ) : (
        <AskFirst
          question={`What you typed on this page is not sent yet, and is lost when you open ${asked.hoaName}.`}
          yes={`Open ${asked.hoaName}`}
          no="Stay here"
          busy={changingTo !== null}
          onYes={() => {
            change(asked);
          }}
          onNo={onClose}
        />
      )}
    </PickerSheet>
  );
}

function Words({
  place,
  isOpening = false,
}: {
  readonly place: OwnPlace;
  readonly isOpening?: boolean;
}) {
  const count = place.newThings ?? 0;
  return (
    <span className={styles.words}>
      <b>{place.hoaName}</b>
      <span>{roleLine(place)}</span>
      {place.status === 'waiting' ? (
        <span>{'An admin has to approve you first'}</span>
      ) : isOpening ? (
        <span className={styles.new}>Opening…</span>
      ) : count === 0 ? null : (
        <span className={styles.new}>
          {count === 1 ? '1 new thing' : `${String(count)} new things`}
        </span>
      )}
    </span>
  );
}
