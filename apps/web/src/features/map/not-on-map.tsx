import { useState } from 'react';
import { Button } from '../../components/button.tsx';
import { Sheet } from '../../components/desk.tsx';
import type { Lot } from './draft.ts';
import styles from './map-editor.module.css';

/** How many names the list shows at first, and how many more each time. */
const NAMES_SHOWN = 60;

interface NotOnMapProps {
  readonly lots: readonly Lot[];
  /** The lot that is drawn next. */
  readonly readyLotId?: number | undefined;
  /** Left out, the list is only to read. */
  readonly onDraw?: (lotId: number) => void;
}

/** The lots that are not on the map. One can be picked to draw it. */
export function NotOnMap({ lots, readyLotId, onDraw }: NotOnMapProps) {
  const [shown, setShown] = useState(NAMES_SHOWN);
  const names = lots.slice(0, shown);
  const more = lots.length - names.length;
  return (
    <Sheet title={`Not on map (${String(lots.length)})`}>
      {lots.length === 0 ? <p className={styles.text}>Every lot is on the map.</p> : null}
      {lots.length > 0 && onDraw !== undefined ? (
        <p className={styles.text}>Tap a lot to draw it. The next one is ready after it.</p>
      ) : null}
      {lots.length === 0 ? null : onDraw === undefined ? (
        <p className={styles.text}>{names.map(({ name }) => name).join(' · ')}</p>
      ) : (
        <ul className={styles.names}>
          {names.map(({ id, name }) => (
            <li key={id}>
              <button
                type="button"
                className={styles.name}
                aria-pressed={id === readyLotId}
                onClick={() => {
                  onDraw(id);
                }}
              >
                {name}
              </button>
            </li>
          ))}
        </ul>
      )}
      {more > 0 ? (
        <Button
          kind="secondary"
          onPress={() => {
            setShown(shown + NAMES_SHOWN);
          }}
        >
          Show more ({String(more)} left)
        </Button>
      ) : null}
    </Sheet>
  );
}
