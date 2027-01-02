import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Loaded } from '../../components/loaded.tsx';
import { Note } from '../../components/slip.tsx';
import styles from './find-lot.module.css';
import { searchLots } from './lot-search.ts';
import { fetchRoute, type LotRoute, type PublishedLot, type PublishedPlace } from './map-api.ts';
import type { ShownRoute } from './map-style.ts';

/** More than this is no list to read through at a gate. */
const LOTS_SHOWN = 20;

/** Finds a lot by its number, or a place by its name. The map already has them, so nothing is asked of the backend. */
export function FindLot({
  lots,
  places,
  onPick,
}: {
  readonly lots: readonly PublishedLot[];
  /** Found by their names, before the lots. */
  readonly places: readonly PublishedPlace[];
  readonly onPick: (key: string, kind: 'lot' | 'place') => void;
}) {
  const [typed, setTyped] = useState('');
  // A new field is empty again after a lot was picked.
  const [searches, setSearches] = useState(0);
  const found = useMemo(() => searchLots(lots, typed), [lots, typed]);
  const asked = typed.trim().toLowerCase();
  const foundPlaces =
    asked === '' ? [] : places.filter(({ name }) => name.toLowerCase().includes(asked));
  const pick = (key: string, kind: 'lot' | 'place') => {
    setTyped('');
    setSearches(searches + 1);
    onPick(key, kind);
  };

  return (
    <search className={styles.search}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const [place] = foundPlaces;
          const [lot] = found;
          if (place !== undefined) {
            pick(place.key, 'place');
          } else if (lot !== undefined) {
            pick(lot.key, 'lot');
          }
        }}
      >
        <label key={searches} className={styles.field}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
            <path d="M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14M16 16l5 5" />
          </svg>
          <input
            aria-label="Find a lot or a place"
            name="lot"
            type="search"
            autoComplete="off"
            placeholder="Find a lot or a place"
            onChange={(event) => {
              setTyped(event.target.value);
            }}
          />
        </label>
      </form>
      {typed.trim() === '' ? null : (
        <div className={styles.found}>
          <output className={styles.count}>{countOf(found.length, foundPlaces.length)}</output>
          {foundPlaces.length === 0 ? null : (
            <ul aria-label="Places found">
              {foundPlaces.map(({ key, name, openingHours }) => (
                <li key={key}>
                  <button
                    type="button"
                    onClick={() => {
                      pick(key, 'place');
                    }}
                  >
                    <span className={styles.name}>{name}</span> {openingHours}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <ul aria-label="Lots found">
            {found.slice(0, LOTS_SHOWN).map(({ key, name, street }) => (
              <li key={key}>
                <button
                  type="button"
                  onClick={() => {
                    pick(key, 'lot');
                  }}
                >
                  <span className={styles.name}>{name}</span> {street}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </search>
  );
}

function countOf(count: number, places: number): string {
  if (count === 0 && places === 0) {
    return 'No lot or place on the map matches.';
  }
  if (places > 0 && count <= LOTS_SHOWN) {
    return `${String(places + count)} found.`;
  }
  return count > LOTS_SHOWN
    ? `Showing ${String(LOTS_SHOWN)} of ${String(count)} lots. Type more to narrow them down.`
    : `${String(count)} ${count === 1 ? 'lot' : 'lots'} found.`;
}

/** The way to the lot that is shown, or nothing when no lot is. */
export function useRoute(hoaId: number, lotKey: string | null, gateKey: string | null) {
  const query = useQuery({
    queryKey: ['map', 'route', hoaId, lotKey, gateKey],
    queryFn: ({ signal }) => fetchRoute(hoaId, lotKey ?? '', gateKey, signal),
    enabled: lotKey !== null,
  });
  const route = query.data;
  const shown = useMemo(
    (): ShownRoute | undefined =>
      lotKey === null || route === undefined
        ? undefined
        : {
            to: lotKey,
            from: route.gate?.key ?? null,
            line: route.line,
            isAlongRoads: route.kind === 'along_roads',
          },
    [lotKey, route],
  );
  return { query, shown };
}

/** Where the way starts, or why there is none. */
export function RouteNote({ query }: { readonly query: ReturnType<typeof useRoute>['query'] }) {
  return <Loaded query={query}>{(route) => <Way route={route} />}</Loaded>;
}

function Way({ route: { gate, kind } }: { readonly route: LotRoute }) {
  if (gate === null) {
    return <Note>Route not available. There is no gate on the map to start from.</Note>;
  }
  return kind === 'along_roads' ? (
    <p className={styles.way}>
      Route from <b>{gate.name}</b>
    </p>
  ) : (
    <Note>Route not available. The dashed line shows the direction from {gate.name}.</Note>
  );
}
