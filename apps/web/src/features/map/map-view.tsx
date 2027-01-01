import { useQuery } from '@tanstack/react-query';
import { type ReactNode, useId, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { ButtonLink } from '../../components/button.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Stamp } from '../../components/rows.tsx';
import { Warning } from '../../components/slip.tsx';
import { StateMessage } from '../../components/state-message.tsx';
import { DuesLegend, LotDuesSheet, useDues } from './dues-view.tsx';
import { FindLot, RouteNote, useRoute } from './find-lot.tsx';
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
  role,
  isDuesView = false,
  hasBills,
}: {
  readonly hoaId: number;
  /** Who looks. */
  readonly role: 'hoa_admin' | 'hoa_member' | 'security';
  /** For an admin: colors each lot by its dues, and says who lives there. */
  readonly isDuesView?: boolean;
  /** Whether the person who looks has a page with their own bills. */
  readonly hasBills: boolean;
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
          <Published
            hoaId={hoaId}
            map={map}
            homeKey={homeKey}
            role={role}
            isDuesView={isDuesView && role === 'hoa_admin'}
            hasBills={hasBills}
          />
        )
      }
    </Loaded>
  );
}

interface PublishedProps {
  readonly hoaId: number;
  readonly map: NonNullable<PublishedMap['map']>;
  readonly homeKey: string | null;
  readonly role: Parameters<typeof MapView>[0]['role'];
  readonly isDuesView: boolean;
  readonly hasBills: boolean;
}

function Published({ hoaId, map, homeKey, role, isDuesView, hasBills }: PublishedProps) {
  const [tapped, setTapped] = useState<ShapeId | null>(null);
  // Guards and admins find lots. Gate Pass will open this address after a scan.
  const canFindLots = role !== 'hoa_member' && !isDuesView;
  const [address, setAddress] = useSearchParams();
  const goal = canFindLots ? address.get('lot') : null;
  const route = useRoute(hoaId, goal, address.get('from'));
  const selected = goal ?? tapped;
  const select = (key: ShapeId | null) => {
    setTapped(key);
    if (goal !== null) {
      setAddress({});
    }
  };
  const shapes = useMemo(() => toShapes(map, homeKey), [map, homeKey]);
  const dues = useDues(hoaId, isDuesView);
  const place = map.places.find(({ key }) => key === selected);
  // Nothing tapped yet: what someone looks for first is their own home.
  const lot =
    place === undefined
      ? (map.lots.find(({ key }) => key === selected) ??
        map.lots.find(({ key }) => key === homeKey))
      : undefined;
  const lotDues = dues.lots?.find(({ key }) => key === lot?.key);
  // The map takes the height that is left on a phone. At the desk the page scrolls past it.
  const isFullScreen = role !== 'hoa_admin';

  return (
    <div className={isFullScreen ? `${styles.view} ${styles.full}` : styles.view}>
      {isDuesView ? (
        <div className={styles.over}>
          <DuesLegend query={dues.query} />
        </div>
      ) : null}
      {canFindLots ? (
        <div className={styles.over}>
          <FindLot
            lots={map.lots}
            onPick={(lotKey) => {
              setAddress({ lot: lotKey });
            }}
          />
        </div>
      ) : null}
      <div className={styles.map}>
        <LotList lots={map.lots} selected={selected} onPick={select} />
        <div className={styles.fill}>
          <HoaMap
            label="HOA map"
            shapes={shapes}
            dues={dues.colors}
            route={route.shown}
            selected={selected}
            onSelect={select}
          />
        </div>
      </div>
      <section aria-label="On the map" aria-live="polite" className={styles.panel}>
        {place === undefined ? null : <PlaceSheet key={place.key} hoaId={hoaId} place={place} />}
        {goal === null || map.lots.some(({ key }) => key === goal) ? null : (
          <Warning>That lot is not on the map.</Warning>
        )}
        {lot === undefined || lotDues !== undefined ? null : (
          <LotSheet lot={lot} isHome={lot.key === homeKey} hasBills={hasBills}>
            {goal === null ? null : <RouteNote query={route.query} />}
            {goal === null && canFindLots ? (
              <ButtonLink
                kind="secondary"
                to={`?${new URLSearchParams({ lot: lot.key }).toString()}`}
              >
                Show the route
              </ButtonLink>
            ) : null}
          </LotSheet>
        )}
        {lot === undefined || lotDues === undefined ? null : (
          <LotDuesSheet key={lot.key} hoaId={hoaId} lot={lot} dues={lotDues} />
        )}
        <p className={styles.hint}>
          {isDuesView
            ? 'Tap a lot to see its members, its balance and its bills. Only admins see this.'
            : 'Tap any lot to see its number and street. Tap a place for its photo, hours and note. The map never shows who lives in a lot.'}
        </p>
      </section>
    </div>
  );
}

function LotSheet({
  lot,
  isHome,
  hasBills,
  children,
}: {
  readonly lot: PublishedLot;
  readonly isHome: boolean;
  /** Whether the person who looks has a page with their own bills. */
  readonly hasBills: boolean;
  /** What else there is to know or do about the lot. */
  readonly children?: ReactNode;
}) {
  return (
    <div className={styles.sheet}>
      <div className={styles.head}>
        <h2 className={styles.name}>{lot.name}</h2>
        {isHome ? <Stamp kind="good">Your home</Stamp> : null}
      </div>
      {lot.street === null ? null : <p className={styles.line}>{lot.street}</p>}
      {isHome && hasBills ? (
        <ButtonLink kind="secondary" to="/bills">
          View my bills
        </ButtonLink>
      ) : null}
      {children}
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
    roads: roads.map(({ key, name, shape }) => ({ id: key, name, shape })),
  };
}
