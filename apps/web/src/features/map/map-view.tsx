import { useQuery } from '@tanstack/react-query';
import { type ReactNode, useId, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Loaded } from '../../components/loaded.tsx';
import { Stamp } from '../../components/rows.tsx';
import { StateMessage } from '../../components/state-message.tsx';
import { HoaMap } from './hoa-map.tsx';
import {
  fetchMap,
  placePhotoLink,
  type PublishedLot,
  type PublishedMap,
  type PublishedPlace,
} from './map-api.ts';
import type { HoaShapes, ShapeId } from './map-style.ts';
import styles from './map-view.module.css';
import { PLACE_NAMES } from './shapes.ts';

/** The map an HOA published, with what was tapped under it on a phone and beside it on a wide screen (add-map, viewing). */
export function MapView({
  hoaId,
  isFullScreen,
}: {
  readonly hoaId: number;
  /** The map takes the height that is left on a phone. Otherwise the page scrolls past it. */
  readonly isFullScreen: boolean;
}) {
  const published = useQuery({
    queryKey: ['map', 'published', hoaId],
    queryFn: ({ signal }) => fetchMap(hoaId, signal),
  });
  return (
    <Loaded query={published}>
      {({ map, homeKey }) =>
        map === null ? (
          <StateMessage kind="waiting" title="Your HOA’s map is coming soon">
            It shows here once your HOA publishes it.
          </StateMessage>
        ) : (
          <Published hoaId={hoaId} map={map} homeKey={homeKey} isFullScreen={isFullScreen} />
        )
      }
    </Loaded>
  );
}

interface PublishedProps {
  readonly hoaId: number;
  readonly map: NonNullable<PublishedMap['map']>;
  readonly homeKey: string | null;
  readonly isFullScreen: boolean;
}

function Published({ hoaId, map, homeKey, isFullScreen }: PublishedProps) {
  const [selected, setSelected] = useState<ShapeId | null>(null);
  const shapes = useMemo(() => toShapes(map, homeKey), [map, homeKey]);
  const place = map.places.find(({ key }) => key === selected);
  // Nothing tapped yet: what someone looks for first is their own home.
  const lot =
    place === undefined
      ? (map.lots.find(({ key }) => key === selected) ??
        map.lots.find(({ key }) => key === homeKey))
      : undefined;

  return (
    <div className={isFullScreen ? `${styles.view} ${styles.full}` : styles.view}>
      <div className={styles.map}>
        <LotList lots={map.lots} selected={selected} onPick={setSelected} />
        <div className={styles.fill}>
          <HoaMap label="HOA map" shapes={shapes} selected={selected} onSelect={setSelected} />
        </div>
      </div>
      <section aria-label="On the map" aria-live="polite" className={styles.panel}>
        {place === undefined ? null : <PlaceSheet key={place.key} hoaId={hoaId} place={place} />}
        {lot === undefined ? null : <LotSheet lot={lot} isHome={lot.key === homeKey} />}
        <p className={styles.hint}>
          Tap any lot to see its number and street. Tap a place for its photo, hours and note. The
          map never shows who lives in a lot.
        </p>
      </section>
    </div>
  );
}

function LotSheet({ lot, isHome }: { readonly lot: PublishedLot; readonly isHome: boolean }) {
  return (
    <div className={styles.sheet}>
      <div className={styles.head}>
        <h2 className={styles.name}>{lot.name}</h2>
        {isHome ? <Stamp kind="good">Your home</Stamp> : null}
      </div>
      {lot.street === null ? null : <p className={styles.line}>{lot.street}</p>}
      {isHome ? <Link to="/bills">View my bills</Link> : null}
    </div>
  );
}

function PlaceSheet({ hoaId, place }: { readonly hoaId: number; readonly place: PublishedPlace }) {
  const { name, type, openingHours, note, hasPhoto } = place;
  return (
    <div className={styles.sheet}>
      <h2 className={styles.name}>{name}</h2>
      {/* The type of a place called "Clubhouse" says nothing new. */}
      {type === 'other' || name === PLACE_NAMES[type] ? null : (
        <p className={styles.line}>{PLACE_NAMES[type]}</p>
      )}
      {openingHours === null ? null : <p className={styles.text}>{openingHours}</p>}
      {note === null ? null : <p className={styles.text}>{note}</p>}
      {hasPhoto ? <PlacePhoto hoaId={hoaId} place={place} /> : null}
    </div>
  );
}

function PlacePhoto({ hoaId, place }: { readonly hoaId: number; readonly place: PublishedPlace }) {
  const [isBroken, setBroken] = useState(false);
  const { data: url, isError } = useQuery({
    queryKey: ['map', 'place-photo', hoaId, place.key],
    queryFn: ({ signal }) => placePhotoLink(hoaId, place.key, signal),
    // An address works for a minute, so each time the place opens it is asked for anew.
    staleTime: Infinity,
    gcTime: 0,
  });
  if (isError || isBroken) {
    return <p className={styles.line}>The photo could not be shown.</p>;
  }
  return url === undefined ? null : (
    <img
      src={url}
      alt={`How ${place.name} looks`}
      className={styles.photo}
      onError={() => {
        setBroken(true);
      }}
    />
  );
}

/**
 * The lots as a list, for those who cannot tap the map. Places are buttons on
 * the map itself. It shows only while the keyboard is on it.
 */
function LotList({
  lots,
  selected,
  onPick,
}: {
  readonly lots: readonly PublishedLot[];
  readonly selected: ShapeId | null;
  readonly onPick: (key: string | null) => void;
}): ReactNode {
  const id = useId();
  return (
    <div className={styles.list}>
      <label htmlFor={id}>Go to a lot</label>
      <select
        id={id}
        value={lots.some(({ key }) => key === selected) ? String(selected) : ''}
        onChange={(event) => {
          onPick(event.target.value === '' ? null : event.target.value);
        }}
      >
        <option value="">Pick a lot</option>
        {lots.map(({ key, name }) => (
          <option key={key} value={key}>
            {name}
          </option>
        ))}
      </select>
    </div>
  );
}

function toShapes(
  { lots, places, roads }: NonNullable<PublishedMap['map']>,
  homeKey: string | null,
): HoaShapes {
  return {
    lots: lots.map(({ key, name, shape }) => ({
      id: key,
      name,
      shape,
      mark: key === homeKey ? 'home' : undefined,
    })),
    places: places.map(({ key, name, type, shape }) => ({ id: key, name, type, shape })),
    roads: roads.map(({ key, shape }) => ({ id: key, shape })),
  };
}
