import type { LngLatBounds, Map as MapLibreMap, MapMouseEvent } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { loadStreetTiles, type StreetTiles } from './base-map.ts';
import { findCrowded, stepAside } from './crowding.ts';
import type { DuesOfLots } from './dues.ts';
import { type Covered, type FindingMe, FindMe } from './find-me.ts';
import styles from './hoa-map.module.css';
import { FindingNote, MapButtons } from './map-buttons.tsx';
import { addMapImages } from './map-images.ts';
import { addHomePin, addPlacePin, type PlacePin } from './map-pins.ts';
import {
  hoaMapStyle,
  type HoaShapes,
  type MapColors,
  onlyChosen,
  readMapColors,
  ROUTE_ARROW,
  type ShapeId,
  type ShownRoute,
} from './map-style.ts';
import { boundsOf, loadMapFonts, openMap } from './open-map.ts';

/** How near a lot a tap may land, in pixels. */
const NEAR = 7;
const LOT_LAYERS = ['lot-pins', 'lot-shapes'];
/** How close the map opens on one's home. A narrow lot has room for its number from about here. */
const HOME_ZOOM = 18.5;
/** From here out, places are dots. Their icons would lie over each other and over the lots. */
const ICONS_FROM_ZOOM = 16;
/** Around what the map goes to, in pixels. */
const AIR = 24;
/** The name under a place is wider than its icon, and the label of a home wider than its lot. */
const HALF_A_NAME = 14;
/** The buttons at the right side of the map, with the air around them. */
const SIDE_BUTTONS = { width: 68, bottom: 300 };
/** What + and − take of that. They are not in sight where fingers zoom (map-buttons.module.css). */
const ZOOM_BUTTONS = 96;

interface HoaMapProps {
  /** What the map shows, for screen readers. */
  readonly label: string;
  /** Keep the same object between renders. The map is drawn again for a new one. */
  readonly shapes: HoaShapes;
  /** Given, each lot has the color of its dues. The map stays where it is. */
  readonly dues?: DuesOfLots | undefined;
  /** The way to one lot. The map shows all of it. */
  readonly route?: ShownRoute | undefined;
  /** The lot or place that is open beside the map. */
  readonly selected?: ShapeId | null;
  /** What lies over the map at each side, so that the map shows nothing important there. Keep the same object too. */
  readonly covered?: Covered;
  /** On a page that scrolls past the map: one finger scrolls it, and two move the map. */
  readonly isScrolled?: boolean;
  /** Whether the map fills the window. The caller lays it over the page. */
  readonly isBig: boolean;
  readonly onBig: (isBig: boolean) => void;
  /** What was found in a search. The map goes close to it, each time it is a new object. */
  readonly found?: Found | undefined;
  /** A lot or a place was tapped, or nothing was. */
  readonly onSelect?: (id: ShapeId | null) => void;
}

export interface Found {
  readonly id: ShapeId;
}

const NOTHING: Covered = { top: 0, bottom: 0, left: 0, right: 0 };

/**
 * An HOA's map. It opens on the home of the person who looks, close enough to
 * read the numbers around it, or on the whole map for someone without one. It
 * draws what the HOA drew right away, and the street map under it once that is
 * there. When the street map cannot be loaded, the rest stays, with a note.
 */
export function HoaMap({
  label,
  shapes,
  dues,
  route,
  selected = null,
  covered = NOTHING,
  isScrolled = false,
  isBig,
  onBig,
  found,
  onSelect,
}: HoaMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const [streetsMissing, setStreetsMissing] = useState(false);
  const [finding, setFinding] = useState<FindingMe>('off');
  const [failure, setFailure] = useState<Error>();
  const opened = useRef<OpenedMap>(undefined);
  const latest = useRef({ selected, onSelect, dues, route, covered });

  useEffect(() => {
    latest.current = { selected, onSelect, dues, route, covered };
    opened.current?.choose(selected);
  }, [selected, onSelect, dues, route, covered]);

  useEffect(() => {
    opened.current?.cover(covered);
  }, [covered]);

  useEffect(() => {
    if (found !== undefined) {
      opened.current?.goTo(found.id);
    }
  }, [found]);

  useEffect(() => {
    opened.current?.fill(isBig, isScrolled);
    if (!isBig) {
      return undefined;
    }
    const leave = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onBig(false);
      }
    };
    document.addEventListener('keydown', leave);
    return () => {
      document.removeEventListener('keydown', leave);
    };
  }, [isBig, isScrolled, onBig]);

  useEffect(() => {
    opened.current?.showDues(dues);
  }, [dues]);

  useEffect(() => {
    opened.current?.showRoute(route);
  }, [route]);

  useEffect(() => {
    const closing = new AbortController();

    const open = async (element: HTMLElement) => {
      await loadMapFonts();
      if (closing.signal.aborted) {
        return;
      }
      const colors = readMapColors(element);
      const home = shapes.lots.filter(({ mark }) => mark === 'home');
      const map = openMap(
        element,
        label,
        boundsOf(home.length === 0 ? shapes : { lots: home, places: [], roads: [] }),
        hoaMapStyle(colors, shapes),
        setStreetsMissing,
        home.length === 0 ? undefined : HOME_ZOOM,
        {
          village: boundsOf(shapes),
          padding: withAir(latest.current.covered),
          isScrolled,
        },
      );
      closing.signal.addEventListener('abort', () => {
        map.remove();
      });
      const now = new OpenedMap(
        map,
        shapes,
        colors,
        (id) => latest.current.onSelect?.(id),
        setFinding,
      );
      now.cover(latest.current.covered);
      now.clearSide(false);
      opened.current = now;
      await map.once('style.load');
      if (closing.signal.aborted) {
        return;
      }
      addMapImages(map, colors);
      now.showDues(latest.current.dues);
      now.choose(latest.current.selected);
      now.showRoute(latest.current.route);
      try {
        now.showStreets(await loadStreetTiles(closing.signal));
      } catch {
        if (!closing.signal.aborted) {
          setStreetsMissing(true);
        }
      }
    };
    if (container.current !== null) {
      open(container.current).catch((error: unknown) => {
        setFailure(error instanceof Error ? error : new Error('The map did not open.'));
      });
    }

    return () => {
      opened.current = undefined;
      closing.abort();
    };
  }, [label, shapes, isScrolled]);

  // A map that cannot open at all belongs on the page for problems.
  if (failure !== undefined) {
    throw failure;
  }
  return (
    <div className={styles.frame} data-big-map={isBig}>
      <div ref={container} className={`${styles.map} ${styles.published}`} />
      <MapButtons
        isBig={isBig}
        finding={finding}
        hasHome={shapes.lots.some(({ mark }) => mark === 'home')}
        hasWay={route !== undefined}
        onBig={() => {
          onBig(!isBig);
        }}
        onZoom={(by) => opened.current?.zoom(by)}
        onFindMe={() => opened.current?.findMe()}
        onHome={() => opened.current?.showHome()}
        onWhole={() => opened.current?.showWhole()}
      />
      <div className={styles.notes}>
        {streetsMissing ? (
          <output className={styles.missing}>Map details unavailable</output>
        ) : null}
        <FindingNote finding={finding} className={styles.missing} />
      </div>
    </div>
  );
}

const withAir = ({ top, bottom, left, right }: Covered): Covered => ({
  top: top + AIR,
  bottom: bottom + AIR,
  left: left + AIR + HALF_A_NAME,
  right: right + AIR + HALF_A_NAME,
});

/** A map that is on the page, with what can be tapped on it. */
class OpenedMap {
  private readonly map: MapLibreMap;
  private readonly shapes: HoaShapes;
  /** The gates first, because they keep their icons where it gets crowded. */
  private readonly places: HoaShapes['places'];
  private readonly colors: MapColors;
  private readonly pins: readonly PlacePin[];
  private readonly onTap: (id: ShapeId | null) => void;
  private streets: StreetTiles | undefined;
  private dues: DuesOfLots | undefined;
  private route: ShownRoute | undefined;
  private chosen: ShapeId | null = null;
  private covered: Covered = NOTHING;
  /** The places that are a dot, because there is no room for their icons. */
  private crowded: readonly ShapeId[] = [];
  private readonly finder: FindMe;
  /** Until someone moves the map. What lies over it can still change its size then. */
  private isAtStart = true;

  constructor(
    map: MapLibreMap,
    shapes: HoaShapes,
    colors: MapColors,
    onTap: (id: ShapeId | null) => void,
    onFinding: (finding: FindingMe) => void,
  ) {
    this.map = map;
    this.shapes = shapes;
    this.places = shapes.places.toSorted(
      (a, b) => Number(b.type === 'gate') - Number(a.type === 'gate'),
    );
    this.colors = colors;
    this.onTap = onTap;
    this.pins = shapes.places.flatMap((place) =>
      place.type === undefined
        ? []
        : [
            addPlacePin(map, place, place.type, () => {
              onTap(place.id);
            }),
          ],
    );
    const home = shapes.lots.find(({ mark }) => mark === 'home');
    if (home !== undefined) {
      const bounds = boundsOf({ lots: [home], places: [], roads: [] });
      addHomePin(map, [bounds.getCenter().lng, bounds.getNorth()]);
    }
    this.finder = new FindMe(map, onFinding);
    map.on('click', this.pick);
    map.on('movestart', ({ originalEvent }) => {
      if (originalEvent !== undefined) {
        this.isAtStart = false;
      }
    });
    map.on('zoom', this.sizePins);
    this.sizePins();
  }

  showStreets(streets: StreetTiles): void {
    this.streets = streets;
    this.restyle();
  }

  showDues(dues: DuesOfLots | undefined): void {
    if (dues !== this.dues) {
      this.dues = dues;
      this.restyle();
    }
  }

  /** Keeps what matters in sight when more or less of the map is covered. */
  cover(covered: Covered): void {
    if (covered !== this.covered) {
      this.covered = covered;
      this.finder.keepClearOf(withAir(covered));
      if (this.isAtStart && this.chosen === null && this.route === undefined) {
        this.showStart();
      } else {
        this.showWay();
        this.uncover();
      }
    }
  }

  private showStart(): void {
    const home = this.home();
    this.map.fitBounds(home === undefined ? boundsOf(this.shapes) : this.boundsOfOne(home.id), {
      padding: withAir(this.covered),
      maxZoom: HOME_ZOOM,
      animate: false,
    });
    this.clearSide(false);
  }

  /** Over the whole window there is no page to scroll, so one finger moves the map. */
  fill(isBig: boolean, isScrolled: boolean): void {
    if (isScrolled && !isBig) {
      this.map.cooperativeGestures.enable();
    } else {
      this.map.cooperativeGestures.disable();
    }
    this.map.resize();
    this.showWay();
  }

  /** Out as far as the whole village, and no further, so that it is not lost at a side. */
  zoom(by: number): void {
    this.isAtStart = false;
    const zoom = Math.round(this.map.getZoom() * 2) / 2 + by;
    const whole =
      this.map.cameraForBounds(boundsOf(this.shapes), { padding: withAir(this.covered) })?.zoom ??
      0;
    if (by < 0 && zoom <= whole) {
      this.showVillage();
    } else {
      this.map.zoomTo(zoom);
    }
  }

  findMe(): void {
    this.finder.press();
  }

  /** The whole way, or the whole village when there is none. */
  showWhole(): void {
    this.isAtStart = false;
    if (this.route === undefined) {
      this.showVillage();
    } else {
      this.showWay();
    }
  }

  private showVillage(): void {
    this.map.fitBounds(boundsOf(this.shapes), { padding: withAir(this.covered) });
  }

  showHome(): void {
    const home = this.home();
    if (home !== undefined) {
      this.onTap(home.id);
      this.goTo(home.id);
    }
  }

  /** Close to one lot or place. */
  goTo(id: ShapeId): void {
    this.isAtStart = false;
    void this.map.once('moveend', () => {
      this.clearSide(true);
    });
    this.map.fitBounds(this.boundsOfOne(id), {
      padding: withAir(this.covered),
      maxZoom: HOME_ZOOM,
    });
  }

  /** Moves the map a little when a place lies under the buttons at the side, and the middle stays in sight. */
  clearSide(isSmooth: boolean): void {
    const width = this.map.getContainer().clientWidth;
    const { top, left } = this.covered;
    const isTouch = window.matchMedia('(pointer: coarse)').matches;
    const bottom = top + SIDE_BUTTONS.bottom - (isTouch ? ZOOM_BUTTONS : 0);
    const beside = this.shapes.places
      .map(({ shape }) => this.map.project(shape.coordinates))
      .filter(({ y }) => y > top && y < bottom);
    const step = stepAside(
      beside.map(({ x }) => x),
      { edge: width - SIDE_BUTTONS.width, width, most: (width - left) / 4 },
    );
    if (step !== 0) {
      this.map.panBy([step, 0], { animate: isSmooth });
    }
  }

  private home(): HoaShapes['lots'][number] | undefined {
    return this.shapes.lots.find(({ mark }) => mark === 'home');
  }

  private boundsOfOne(id: ShapeId | null): LngLatBounds {
    return boundsOf({
      lots: this.shapes.lots.filter((lot) => lot.id === id),
      places: this.shapes.places.filter((place) => place.id === id),
      roads: [],
    });
  }

  private showWay(): void {
    const { route } = this;
    if (route !== undefined) {
      const bounds = boundsOf({
        lots: this.shapes.lots.filter((lot) => lot.id === route.to),
        places: [],
        roads: route.line === null ? [] : [{ id: 'route', shape: route.line }],
      });
      this.map.fitBounds(bounds, { padding: withAir(this.covered), maxZoom: HOME_ZOOM });
    }
  }

  /** Moves the map only when what is open lies under something. */
  private uncover(): void {
    const bounds = this.boundsOfOne(this.chosen);
    if (bounds.isEmpty() || this.route !== undefined) {
      return;
    }
    const center = bounds.getCenter();
    const { x, y } = this.map.project(center);
    const { clientWidth, clientHeight } = this.map.getContainer();
    const { top, bottom, left, right } = this.covered;
    const isInSight =
      x > left + AIR &&
      x < clientWidth - right - AIR &&
      y > top + AIR &&
      y < clientHeight - bottom - AIR;
    if (!isInSight) {
      // To the middle of what is free.
      this.map.easeTo({ center, offset: [(left - right) / 2, (top - bottom) / 2] });
    }
  }

  /** Draws the way, marks the gate it starts at, and moves the map to see all of it. */
  showRoute(route: ShownRoute | undefined): void {
    if (route === this.route || !this.isReady()) {
      return;
    }
    this.route = route;
    this.restyle();
    for (const { key, element } of this.pins) {
      element.classList.toggle(styles['start'] ?? 'start', key === route?.from);
    }
    this.showWay();
  }

  /** Marks this lot or place, and moves the map to it when it is out of sight. */
  choose(id: ShapeId | null): void {
    this.chosen = id;
    this.isAtStart &&= id === null;
    for (const { key, element } of this.pins) {
      element.setAttribute('aria-pressed', String(key === id));
    }
    if (this.map.getLayer('lot-chosen') === undefined) {
      // The style is still loading. This is called again once it is there.
      return;
    }
    this.map.setFilter('lot-chosen', onlyChosen(id));
    const bounds = this.boundsOfOne(id);
    if (id !== null && !bounds.isEmpty() && !this.map.getBounds().contains(bounds.getCenter())) {
      this.goTo(id);
    } else {
      this.uncover();
    }
  }

  /** Before the images are there, the style is still loading. Everything is shown again after it. */
  private isReady(): boolean {
    return this.map.hasImage(ROUTE_ARROW);
  }

  /** The map library changes only what is different, so the map does not blink or move. */
  private restyle(): void {
    if (this.isReady()) {
      const { streets, chosen, dues, route } = this;
      this.map.setStyle(hoaMapStyle(this.colors, this.shapes, { streets, chosen, dues, route }));
      this.hideCrowdedNames();
    }
  }

  private readonly sizePins = (): void => {
    this.map
      .getContainer()
      .classList.toggle(styles['far'] ?? 'far', this.map.getZoom() < ICONS_FROM_ZOOM);
    const home = this.home();
    const taken = home === undefined ? [] : [this.boundsOfOne(home.id).getCenter()];
    const isCrowded = findCrowded(
      this.places.map(({ shape }) => this.map.project(shape.coordinates)),
      taken.map((at) => this.map.project(at)),
    );
    const crowded = this.places.filter((_, index) => isCrowded[index]).map(({ id }) => id);
    if (crowded.join() === this.crowded.join()) {
      return;
    }
    this.crowded = crowded;
    for (const { key, element } of this.pins) {
      element.classList.toggle(styles['crowded'] ?? 'crowded', crowded.includes(key));
    }
    this.hideCrowdedNames();
  };

  private hideCrowdedNames(): void {
    if (this.map.getLayer('place-names') !== undefined) {
      this.map.setFilter('place-names', [
        '!',
        ['in', ['get', 'id'], ['literal', [...this.crowded]]],
      ]);
    }
  }

  private readonly pick = ({ point }: MapMouseEvent): void => {
    const layers = LOT_LAYERS.filter((layer) => this.map.getLayer(layer) !== undefined);
    // What is right under the finger goes before what is only near it.
    const [exact] = this.map.queryRenderedFeatures(point, { layers });
    const [near] = this.map.queryRenderedFeatures(
      [
        [point.x - NEAR, point.y - NEAR],
        [point.x + NEAR, point.y + NEAR],
      ],
      { layers },
    );
    const id: unknown = (exact ?? near)?.properties['id'];
    this.onTap(typeof id === 'string' || typeof id === 'number' ? id : null);
  };
}
