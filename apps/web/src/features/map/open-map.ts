import {
  LngLatBounds,
  Map as MapLibreMap,
  NavigationControl,
  setWorkerUrl,
  type StyleSpecification,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { type HoaShapes, type Position, type Shape, STREETS } from './map-style.ts';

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

/**
 * Opens a map on this element, zoomed to what the HOA drew. The caller adds
 * the street map, and is told when it is missing.
 */
export function openMap(
  container: HTMLElement,
  label: string,
  shapes: HoaShapes,
  style: StyleSpecification,
  onStreetsMissing: (missing: boolean) => void,
): MapLibreMap {
  const bounds = boundsOf(shapes);
  const map = new MapLibreMap({
    container,
    style,
    locale: { 'Map.Title': label },
    ...(bounds.isEmpty()
      ? NOWHERE_YET
      : { bounds, fitBoundsOptions: { padding: 40, maxZoom: 19 } }),
  });
  map.addControl(new NavigationControl({ visualizePitch: false }), 'top-right');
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

export function boundsOf({ lots, places, roads }: HoaShapes): LngLatBounds {
  const bounds = new LngLatBounds();
  for (const { shape } of [...lots, ...places, ...roads]) {
    for (const position of positionsOf(shape)) {
      bounds.extend(position);
    }
  }
  return bounds;
}

export function positionsOf(shape: Shape): readonly Position[] {
  switch (shape.type) {
    case 'Point':
      return [shape.coordinates];
    case 'LineString':
      return shape.coordinates;
    case 'Polygon':
    default:
      return shape.coordinates.flat();
  }
}
