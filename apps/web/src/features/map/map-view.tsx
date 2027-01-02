import { useQuery } from '@tanstack/react-query';
import {
  type CSSProperties,
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useSearchParams } from 'react-router';
import { CloseLook } from '../../components/close-look.tsx';
import { PhotoPrint } from '../../components/photo-print.tsx';
import { ButtonLink } from '../../components/button.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Stamp } from '../../components/rows.tsx';
import { Warning } from '../../components/slip.tsx';
import { StateMessage } from '../../components/state-message.tsx';
import { DuesLegend, LotDuesSheet, useDues } from './dues-view.tsx';
import { FindLot, RouteNote, useRoute } from './find-lot.tsx';
import { type Found, HoaMap } from './hoa-map.tsx';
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

/** The map an HOA published, with the search and what was tapped lying on it (add-map, viewing). */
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
  const [isHomeClosed, setHomeClosed] = useState(false);
  const [found, setFound] = useState<Found>();
  const [isBig, setBig] = useState(false);
  // Guards and admins get the way to a lot. Gate Pass opens this address after a scan.
  const canSeeWay = role !== 'hoa_member' && !isDuesView;
  const [address, setAddress] = useSearchParams();
  const goal = canSeeWay ? address.get('lot') : null;
  const route = useRoute(hoaId, goal, address.get('from'));
  const selected = goal ?? tapped;
  const select = (key: ShapeId | null) => {
    setTapped(key);
    setHomeClosed(false);
    if (goal !== null) {
      setAddress({});
    }
  };
  const pick = (key: string, kind: 'lot' | 'place') => {
    if (kind === 'lot' && canSeeWay) {
      setAddress({ lot: key });
    } else {
      select(key);
      setFound({ id: key });
    }
  };
  const shapes = useMemo(() => toShapes(map, homeKey), [map, homeKey]);
  const dues = useDues(hoaId, isDuesView);
  const place = map.places.find(({ key }) => key === selected);
  // Nothing tapped yet: what someone looks for first is their own home.
  const shownLot = selected ?? (isHomeClosed ? null : homeKey);
  const lot =
    place === undefined
      ? (map.lots.find(({ key }) => key === shownLot) ??
        map.lots.find(({ key }) => key === homeKey && selected !== null))
      : undefined;
  const lotDues = dues.lots?.find(({ key }) => key === lot?.key);
  const isOpen = selected !== null || lot !== undefined;
  const view = useRef<HTMLDivElement>(null);
  const over = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const covered = useCovered(view, over, panel);

  return (
    <div
      ref={view}
      data-fills=""
      className={[
        styles.view,
        role === 'hoa_admin' ? styles.desk : '',
        isBig ? styles.big : '',
      ].join(' ')}
      style={covered.style}
    >
      <LotList lots={map.lots} selected={selected} onPick={select} />
      <div className={styles.fill}>
        <HoaMap
          label="HOA map"
          shapes={shapes}
          dues={dues.colors}
          route={route.shown}
          selected={selected}
          covered={covered.sides}
          found={found}
          isBig={isBig}
          onBig={setBig}
          onSelect={select}
        />
      </div>
      <div className={styles.beside}>
        {isDuesView ? (
          <div
            ref={over}
            className={selected === null ? styles.over : `${styles.over} ${styles.spare}`}
          >
            <div className={styles.legend}>
              <DuesLegend query={dues.query} />
            </div>
          </div>
        ) : (
          <div ref={over} className={styles.over}>
            <FindLot lots={map.lots} places={map.places} onPick={pick} />
          </div>
        )}
        <section ref={panel} aria-label="On the map" aria-live="polite" className={styles.panel}>
          {isOpen ? (
            <button
              type="button"
              aria-label="Close"
              className={styles.close}
              onClick={() => {
                select(null);
                setHomeClosed(true);
              }}
            >
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          ) : (
            <p className={styles.hint}>
              {isDuesView
                ? 'Tap a lot to see its members, balance and bills.'
                : 'Tap a lot or a place to see what it is.'}
            </p>
          )}
          {place === undefined ? null : <PlaceSheet key={place.key} hoaId={hoaId} place={place} />}
          {goal === null || map.lots.some(({ key }) => key === goal) ? null : (
            <Warning>That lot is not on the map.</Warning>
          )}
          {lot === undefined || lotDues !== undefined ? null : (
            <LotSheet lot={lot} isHome={lot.key === homeKey} hasBills={hasBills}>
              {goal === null ? null : <RouteNote query={route.query} />}
              {goal === null && canSeeWay ? (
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
        </section>
      </div>
    </div>
  );
}

/** From here on the search and the panel are at the left of the map, as in the styles. */
const WIDE = 700;
/** What lies at the left of a wide map, and the row of buttons at the bottom. */
const BESIDE = { left: 344, bottom: 60 };
/** Around what lies on the map. */
const GAP = 12;
/** The buttons at the right of the map. */
const BUTTONS = 56;

/** How much of the map lies under the search, the panel and the buttons, whatever is in them. */
function useCovered(
  view: RefObject<HTMLElement | null>,
  over: RefObject<HTMLElement | null>,
  panel: RefObject<HTMLElement | null>,
) {
  const [size, setSize] = useState({ isWide: false, over: 0, panel: 0 });
  useEffect(() => {
    const parts = [view.current, over.current, panel.current].filter((part) => part !== null);
    const measure = () => {
      const now = {
        isWide: (view.current?.clientWidth ?? 0) >= WIDE,
        over: over.current?.offsetHeight ?? 0,
        panel: panel.current?.offsetHeight ?? 0,
      };
      setSize((was) =>
        was.isWide === now.isWide && was.over === now.over && was.panel === now.panel ? was : now,
      );
    };
    const watch = new ResizeObserver(measure);
    for (const part of parts) {
      watch.observe(part);
    }
    return () => {
      watch.disconnect();
    };
  }, [view, over, panel]);
  return useMemo(
    () => ({
      sides: size.isWide
        ? { top: 0, bottom: BESIDE.bottom, left: BESIDE.left, right: BUTTONS }
        : {
            top: size.over === 0 ? 0 : size.over + GAP,
            bottom: size.panel + 2 * GAP + 44,
            left: 0,
            right: BUTTONS,
          },
      style: {
        '--over-height': `${String(size.over === 0 ? 0 : size.over + GAP)}px`,
        '--panel-height': `${String(size.panel)}px`,
      } as CSSProperties,
    }),
    [size],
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
  const {
    data: url,
    isError,
    refetch,
  } = useQuery({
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
    <PhotoPrint
      look="flat"
      title={place.name}
      picture={
        <img
          src={url}
          alt={`How ${place.name} looks`}
          className={styles.photo}
          onError={() => {
            setBroken(true);
          }}
        />
      }
      large={
        <CloseLook
          url={url}
          alt={`How ${place.name} looks, large`}
          onExpired={() => void refetch()}
        />
      }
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
