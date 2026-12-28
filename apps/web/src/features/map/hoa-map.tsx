import type { Map as MapLibreMap, MapMouseEvent } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { loadStreetTiles, type StreetTiles } from './base-map.ts';
import { addDuesPatterns } from './dues-patterns.ts';
import type { DuesOfLots } from './dues.ts';
import styles from './hoa-map.module.css';
import { addHomePin, addPlacePin, type PlacePin } from './map-pins.ts';
import {
  DUES_PATTERNS,
  hoaMapStyle,
  type HoaShapes,
  type MapColors,
  onlyChosen,
  readMapColors,
  type ShapeId,
} from './map-style.ts';
import { boundsOf, loadMapFonts, openMap } from './open-map.ts';

/** How near a lot a tap may land, in pixels. */
const NEAR = 7;
const LOT_LAYERS = ['lot-pins', 'lot-shapes'];
/** How close the map comes to a lot that was picked from the list. */
const CLOSE_UP = { padding: 80, maxZoom: 18 };
/** How close the map opens on one's home. A narrow lot has room for its number from about here. */
const HOME_ZOOM = 18.5;
/** From here out, places are dots. Their icons would lie over each other and over the lots. */
const ICONS_FROM_ZOOM = 16;

interface HoaMapProps {
  /** What the map shows, for screen readers. */
  readonly label: string;
  /** Keep the same object between renders. The map is drawn again for a new one. */
  readonly shapes: HoaShapes;
  /** Given, each lot has the color of its dues. The map stays where it is. */
  readonly dues?: DuesOfLots | undefined;
  /** The lot or place that is open beside the map. */
  readonly selected?: ShapeId | null;
  /** A lot or a place was tapped, or nothing was. */
  readonly onSelect?: (id: ShapeId | null) => void;
}

/**
 * An HOA's map. It opens on the home of the person who looks, close enough to
 * read the numbers around it, or on the whole map for someone without one. It
 * draws what the HOA drew right away, and the street map under it once that is
 * there. When the street map cannot be loaded, the rest stays, with a note.
 */
export function HoaMap({ label, shapes, dues, selected = null, onSelect }: HoaMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const [streetsMissing, setStreetsMissing] = useState(false);
  const [failure, setFailure] = useState<Error>();
  const opened = useRef<OpenedMap>(undefined);
  const latest = useRef({ selected, onSelect, dues });

  useEffect(() => {
    latest.current = { selected, onSelect, dues };
    opened.current?.choose(selected);
  }, [selected, onSelect, dues]);

  useEffect(() => {
    opened.current?.showDues(dues);
  }, [dues]);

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
      );
      closing.signal.addEventListener('abort', () => {
        map.remove();
      });
      const now = new OpenedMap(map, shapes, colors, (id) => latest.current.onSelect?.(id));
      opened.current = now;
      await map.once('style.load');
      if (closing.signal.aborted) {
        return;
      }
      addDuesPatterns(map, colors);
      now.showDues(latest.current.dues);
      now.choose(latest.current.selected);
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
  }, [label, shapes]);

  // A map that cannot open at all belongs on the page for problems.
  if (failure !== undefined) {
    throw failure;
  }
  return (
    <div className={styles.frame}>
      <div ref={container} className={styles.map} />
      <div className={styles.notes}>
        {streetsMissing ? (
          <output className={styles.missing}>Map details unavailable</output>
        ) : null}
      </div>
    </div>
  );
}

/** A map that is on the page, with what can be tapped on it. */
class OpenedMap {
  private readonly map: MapLibreMap;
  private readonly shapes: HoaShapes;
  private readonly colors: MapColors;
  private readonly pins: readonly PlacePin[];
  private readonly onTap: (id: ShapeId | null) => void;
  private streets: StreetTiles | undefined;
  private dues: DuesOfLots | undefined;
  private chosen: ShapeId | null = null;

  constructor(
    map: MapLibreMap,
    shapes: HoaShapes,
    colors: MapColors,
    onTap: (id: ShapeId | null) => void,
  ) {
    this.map = map;
    this.shapes = shapes;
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
    map.on('click', this.pick);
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

  /** Marks this lot or place, and moves the map to it when it is out of sight. */
  choose(id: ShapeId | null): void {
    this.chosen = id;
    for (const { key, element } of this.pins) {
      element.setAttribute('aria-pressed', String(key === id));
    }
    if (this.map.getLayer('lot-chosen') === undefined) {
      // The style is still loading. This is called again once it is there.
      return;
    }
    this.map.setFilter('lot-chosen', onlyChosen(id));
    const bounds = boundsOf({
      lots: this.shapes.lots.filter((lot) => lot.id === id),
      places: this.shapes.places.filter((place) => place.id === id),
      roads: [],
    });
    if (!bounds.isEmpty() && !this.map.getBounds().contains(bounds.getCenter())) {
      this.map.fitBounds(bounds, CLOSE_UP);
    }
  }

  /** The map library changes only what is different, so the map does not blink or move. */
  private restyle(): void {
    // Before the patterns are there, the style is still loading. This is called again after it.
    if (this.map.hasImage(DUES_PATTERNS.overdue)) {
      const { streets, chosen, dues } = this;
      this.map.setStyle(hoaMapStyle(this.colors, this.shapes, { streets, chosen, dues }));
    }
  }

  private readonly sizePins = (): void => {
    this.map
      .getContainer()
      .classList.toggle(styles['far'] ?? 'far', this.map.getZoom() < ICONS_FROM_ZOOM);
  };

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
