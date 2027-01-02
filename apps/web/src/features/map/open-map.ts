import {
  AttributionControl,
  LngLatBounds,
  Map as MapLibreMap,
  NavigationControl,
  setWorkerUrl,
  type StyleSpecification,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import type { Covered } from './find-me.ts';
import { type HoaShapes, positionsOf, STREETS } from './map-style.ts';

// Vite moves files, so the map library cannot find its own worker.
setWorkerUrl(workerUrl);

/** The fonts the map draws its text with. */
const FONTS = ['600 12px Archivo', '800 12px Archivo'];

/** What an empty map shows: the Philippines. */
const NOWHERE_YET: { center: [number, number]; zoom: number } = { center: [122, 12.5], zoom: 5 };

/** A font that is not loaded yet would be replaced, so wait for them before drawing. */
export async function loadMapFonts(): Promise<void> {
  await Promise.allSettled(FONTS.map((font) => document.fonts.load(font)));
}

/** How long the credits of the map stay open. After it they are behind a button, as their rules allow. */
const CREDITS_OPEN = 3000;

/** For a map to look at, and not to draw on. */
interface Viewing {
  /** One can't move the map away from it. */
  readonly village: LngLatBounds;
  readonly padding: Covered;
  /** On a page that scrolls past the map. */
  readonly isScrolled: boolean;
}

/**
 * Opens a map on this element, zoomed to these bounds, but no closer than `maxZoom`. The caller adds
 * the street map, and is told when it is missing.
 */
export function openMap(
  container: HTMLElement,
  label: string,
  bounds: LngLatBounds,
  style: StyleSpecification,
  onStreetsMissing: (missing: boolean) => void,
  maxZoom = 19,
  viewing?: Viewing,
): MapLibreMap {
  const map = new MapLibreMap({
    container,
    style,
    attributionControl: false,
    locale: {
      'Map.Title': label,
      'CooperativeGesturesHandler.MobileHelpText': 'Use two fingers to move the map',
      'CooperativeGesturesHandler.WindowsHelpText': 'Hold Ctrl and scroll to zoom the map',
      'CooperativeGesturesHandler.MacHelpText': 'Hold ⌘ and scroll to zoom the map',
    },
    ...(viewing === undefined
      ? {}
      : {
          cooperativeGestures: viewing.isScrolled,
          ...(viewing.village.isEmpty() ? {} : { maxBounds: around(viewing.village) }),
        }),
    ...(bounds.isEmpty()
      ? NOWHERE_YET
      : { bounds, fitBoundsOptions: { padding: viewing?.padding ?? 40, maxZoom } }),
  });
  map.addControl(new AttributionControl({ compact: true }), 'bottom-right');
  if (viewing === undefined) {
    map.addControl(new NavigationControl({ visualizePitch: false }), 'top-right');
  } else {
    // A view that shows lots has buttons of its own.
    closeCredits(map, container);
  }
  map.on('error', (event) => {
    if ('sourceId' in event && event.sourceId === STREETS) {
      onStreetsMissing(true);
    }
  });
  map.on('sourcedata', ({ sourceId, tile }) => {
    if (sourceId === STREETS && tile?.hasData() === true) {
      onStreetsMissing(false);
    }
  });
  return map;
}

function closeCredits(map: MapLibreMap, container: HTMLElement): void {
  const close = () => {
    setTimeout(() => {
      const credits = container.querySelector('.maplibregl-ctrl-attrib');
      credits?.classList.remove('maplibregl-compact-show');
      credits?.removeAttribute('open');
    }, CREDITS_OPEN);
  };
  // The library opens them again once the street map says whom to name.
  map.on('sourcedata', ({ sourceId, sourceDataType }) => {
    if (sourceId === STREETS && sourceDataType === 'metadata') {
      close();
    }
  });
  close();
}

/** Room around the village to look about, and no more. */
function around(village: LngLatBounds): LngLatBounds {
  const west = village.getWest();
  const south = village.getSouth();
  const width = Math.max(village.getEast() - west, 0.002);
  const height = Math.max(village.getNorth() - south, 0.002);
  return new LngLatBounds(
    [west - width * 2, south - height * 2],
    [west + width * 3, south + height * 3],
  );
}

export function boundsOf({ lots, places, roads }: HoaShapes): LngLatBounds {
  const bounds = new LngLatBounds();
  for (const { shape } of [...lots, ...places, ...roads]) {
    for (const position of positionsOf(shape)) {
      bounds.extend(position);
    }
  }
  return bounds;
}
