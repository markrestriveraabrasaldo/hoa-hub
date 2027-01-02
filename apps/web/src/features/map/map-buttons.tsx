import type { FindingMe } from './find-me.ts';
import styles from './map-buttons.module.css';

interface MapButtonsProps {
  readonly isBig: boolean;
  readonly finding: FindingMe;
  /** Whether there is a home to go back to. */
  readonly hasHome: boolean;
  /** Whether the map shows the way to a lot. */
  readonly hasWay: boolean;
  readonly onBig: () => void;
  readonly onZoom: (by: number) => void;
  readonly onFindMe: () => void;
  readonly onHome: () => void;
  /** To the whole way when there is one, or the whole village. */
  readonly onWhole: () => void;
}

/** The buttons on a map: at its right side what changes the view, and at the bottom the ways back. */
export function MapButtons({
  isBig,
  finding,
  hasHome,
  hasWay,
  onBig,
  onZoom,
  onFindMe,
  onHome,
  onWhole,
}: MapButtonsProps) {
  return (
    <>
      <div className={styles.side}>
        <button
          type="button"
          aria-label={isBig ? 'Leave full screen' : 'Full screen'}
          onClick={onBig}
        >
          <Line
            d={
              isBig
                ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5'
                : 'M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5'
            }
          />
        </button>
        <div className={styles.zoom}>
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => {
              onZoom(1);
            }}
          >
            <Line d="M12 5v14M5 12h14" />
          </button>
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => {
              onZoom(-1);
            }}
          >
            <Line d="M5 12h14" />
          </button>
        </div>
        <button
          type="button"
          aria-label="Where am I"
          aria-pressed={finding === 'on'}
          onClick={onFindMe}
        >
          <Line d="M12 2v4M12 18v4M2 12h4M18 12h4M12 6a6 6 0 1 0 0 12a6 6 0 1 0 0-12M12 10.5a1.5 1.5 0 1 0 0 3a1.5 1.5 0 1 0 0-3" />
        </button>
      </div>
      <div className={styles.back}>
        {hasHome ? (
          <button type="button" onClick={onHome}>
            <Line d="M3 11l9-7 9 7v9H4v-9M9 20v-6h6v6" />
            My home
          </button>
        ) : null}
        <button type="button" onClick={onWhole}>
          <Line
            d={
              hasWay
                ? 'M6 20v-9a3 3 0 0 1 3-3h9M14 4l4 4-4 4'
                : 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14'
            }
          />
          {hasWay ? 'Whole way' : 'Whole village'}
        </button>
      </div>
    </>
  );
}

const SAYS: Readonly<Record<FindingMe, string | null>> = {
  off: null,
  on: null,
  looking: 'Looking for where you are…',
  missing:
    'We could not get your location. Allow it for this site in your browser, then press the button again.',
  away: 'You are not near the village, so the map can’t show where you are.',
};

/** What to know about "Where am I", when it does not just show a dot. */
export function FindingNote({
  finding,
  className,
}: {
  readonly finding: FindingMe;
  readonly className: string | undefined;
}) {
  const words = SAYS[finding];
  return words === null ? null : <output className={className}>{words}</output>;
}

/** On a 24 by 24 grid, like the icons of the places. */
function Line({ d }: { readonly d: string }) {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
      <path d={d} />
    </svg>
  );
}
