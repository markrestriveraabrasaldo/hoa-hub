import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { ButtonLink } from '../../components/button.tsx';
import { IfBroken } from '../../components/if-broken.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Note } from '../../components/slip.tsx';
import { HoaMap } from './hoa-map.tsx';
import { fetchGuardWay, openVisitorMap, type VisitorMap } from './map-api.ts';
import type { HoaShapes, Position, ShownRoute } from './map-style.ts';
import styles from './lot-way.module.css';

/** For a visitor, who is not signed in: the way from the gate to one lot (add-map, viewing). */
export function VisitorWay({ token }: { readonly token: string }) {
  const visit = useQuery({
    queryKey: ['map', 'visitor', token],
    queryFn: () => openVisitorMap(token),
  });
  return (
    <Loaded query={visit}>
      {({ map }) =>
        map === null ? (
          <p className={styles.way}>There is no map yet. Ask the person you are visiting.</p>
        ) : (
          <Way map={map} fromAfar />
        )
      }
    </Loaded>
  );
}

/** For a guard who just let a visitor in: the way from their gate to the lot (gate-check spec, "Check in"). */
export function GuardWay({ checkInKey }: { readonly checkInKey: string }) {
  const way = useQuery({
    queryKey: ['map', 'guard-way', checkInKey],
    queryFn: ({ signal }) => fetchGuardWay(checkInKey, signal),
    // Without a connection it has to say so at once, and not wait until there is one.
    networkMode: 'always',
    // Nothing about a visitor stays on the phone longer than it shows.
    gcTime: 0,
  });
  return (
    <Loaded query={way}>
      {({ map }) =>
        map === null ? (
          <p className={styles.way}>This lot is not on the map yet.</p>
        ) : (
          <Way map={map} />
        )
      }
    </Loaded>
  );
}

function Way({
  map,
  fromAfar = false,
}: {
  readonly map: VisitorMap;
  /** For someone who still has to get to the gate. */
  readonly fromAfar?: boolean;
}) {
  const [isBig, setBig] = useState(false);
  const { shapes, route } = useMemo(() => toDrawing(map), [map]);
  const { gate, lot } = map;

  return (
    <>
      <p className={styles.way}>
        {gate === null ? null : (
          <>
            <b>{gate.name}</b> to{' '}
          </>
        )}
        <b>{lot.name}</b>
      </p>
      {gate === null ? <Note>Route not available. The map shows where the lot is.</Note> : null}
      {gate === null || route.isAlongRoads ? null : (
        <Note>Route not available. The dashed line shows the direction from {gate.name}.</Note>
      )}
      {gate === null || !fromAfar ? null : (
        <>
          <ButtonLink to={directionsTo(gate.shape.coordinates)} inNewTab icon={<Pin />}>
            {`Directions to ${gate.name}`}
          </ButtonLink>
          <p className={styles.after}>Opens Google Maps. From the gate, follow the map below.</p>
        </>
      )}
      <IfBroken instead={<Note>The map can’t open on this phone.</Note>}>
        <div className={styles.map}>
          <div className={isBig ? styles.big : styles.fill}>
            <HoaMap
              label="Map of the way"
              shapes={shapes}
              route={route}
              selected={LOT}
              covered={BUTTONS}
              isScrolled
              isBig={isBig}
              onBig={setBig}
            />
          </div>
        </div>
      </IfBroken>
    </>
  );
}

/** What the buttons of the map take at each side. */
const BUTTONS = { top: 0, bottom: 56, left: 0, right: 56 };
const GATE = 'gate';
const LOT = 'lot';

/** Opens the Google Maps app, or its page where there is none. It starts at where the person is. */
function directionsTo([longitude, latitude]: Position): string {
  const where = new URLSearchParams({
    api: '1',
    destination: `${String(latitude)},${String(longitude)}`,
  });
  return `https://www.google.com/maps/dir/?${where.toString()}`;
}

function Pin() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" className={styles.pin}>
      <path d="M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11zM12 8a2 2 0 1 0 0 4a2 2 0 1 0 0-4" />
    </svg>
  );
}

/** There is one gate and one lot, so they need no keys from the backend. */
function toDrawing({ gate, lot, route }: VisitorMap): { shapes: HoaShapes; route: ShownRoute } {
  return {
    shapes: {
      lots: [{ id: LOT, ...lot }],
      places: gate === null ? [] : [{ id: GATE, type: 'gate', ...gate }],
      roads: [],
    },
    route: {
      to: LOT,
      from: gate === null ? null : GATE,
      line: route.line,
      isAlongRoads: route.kind === 'along_roads',
    },
  };
}
