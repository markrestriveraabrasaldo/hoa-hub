import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useLocation } from 'react-router';
import { Loaded } from '../../components/loaded.tsx';
import { Screen } from '../../components/screen.tsx';
import { Note } from '../../components/slip.tsx';
import { StateMessage } from '../../components/state-message.tsx';
import { ApiError } from '../../lib/api-client.ts';
import { tokenFromHash } from '../../lib/link-token.ts';
import { HoaMap } from './hoa-map.tsx';
import { openVisitorMap, type VisitorMap } from './map-api.ts';
import type { HoaShapes, ShownRoute } from './map-style.ts';
import styles from './visitor-page.module.css';

/** What the backend says of a token that is no good, or that no link of ours could hold. */
const NOT_A_LINK = ['visitor_link_expired', 'invalid_input'];

/** Where a visitor's link leads, without signing in: the way from the gate to one lot (add-map, viewing). */
export function VisitorPage() {
  const token = tokenFromHash(useLocation().hash);
  // A key, so a second link opened in the same tab starts fresh.
  return token === null ? <Expired /> : <OpenedLink key={token} token={token} />;
}

function OpenedLink({ token }: { readonly token: string }) {
  const visit = useQuery({
    queryKey: ['map', 'visitor', token],
    queryFn: () => openVisitorMap(token),
  });
  // Also when the map was there before, and the link expired since.
  if (visit.error instanceof ApiError && NOT_A_LINK.includes(visit.error.code)) {
    return <Expired />;
  }
  return (
    <Screen title="How to get there">
      <Loaded query={visit}>
        {({ map }) =>
          map === null ? (
            <StateMessage kind="waiting" title="No map yet">
              Ask the person you are visiting for the way.
            </StateMessage>
          ) : (
            <Way map={map} />
          )
        }
      </Loaded>
    </Screen>
  );
}

/** The same for every link that does not work. It says nothing about an HOA. */
function Expired() {
  return (
    <Screen title="HOA Hub">
      <StateMessage kind="refused" title="This link has expired">
        Ask the person you are visiting for a new one.
      </StateMessage>
    </Screen>
  );
}

function Way({ map }: { readonly map: VisitorMap }) {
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
      <div className={styles.map}>
        <div className={styles.fill}>
          <HoaMap label="Map of the way" shapes={shapes} route={route} selected={LOT} />
        </div>
      </div>
    </>
  );
}

const GATE = 'gate';
const LOT = 'lot';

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
