import {
  LngLatBounds,
  Map as MapLibreMap,
  NavigationControl,
  setWorkerUrl,
  type StyleSpecification,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { useEffect, useRef, useState } from 'react';
import { loadStreetTiles } from './base-map.ts';
import styles from './hoa-map.module.css';
import { hoaMapStyle, type HoaShapes, readMapColors, type Shape, STREETS } from './map-style.ts';

// Vite moves files, so the map library cannot find its own worker.
setWorkerUrl(workerUrl);

/** The fonts the map draws its text with. A font that is not loaded yet would be replaced. */
const FONTS = ['600 12px Archivo', '800 12px Archivo'];

/**
 * An HOA's map. It draws what the HOA drew right away, and the street map
 * under it once that is there. When the street map cannot be loaded, the rest
 * stays, with a note.
 */
export function HoaMap({
  label,
  shapes,
}: {
  /** What the map shows, for screen readers. */
  readonly label: string;
  /** Keep the same object between renders. The map is drawn again for a new one. */
  readonly shapes: HoaShapes;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [streetsMissing, setStreetsMissing] = useState(false);
  const [failure, setFailure] = useState<Error>();

  useEffect(() => {
    const closing = new AbortController();
    let map: MapLibreMap | undefined;

    const open = async (element: HTMLElement) => {
      await Promise.allSettled(FONTS.map((font) => document.fonts.load(font)));
      if (closing.signal.aborted) {
        return;
      }
      const colors = readMapColors(element);
      map = openMap(element, label, shapes, hoaMapStyle(colors, shapes), setStreetsMissing);
      try {
        const streets = await loadStreetTiles(closing.signal);
        map.setStyle(hoaMapStyle(colors, shapes, streets));
      } catch {
        setStreetsMissing(true);
      }
    };
    if (container.current !== null) {
      open(container.current).catch((error: unknown) => {
        setFailure(error instanceof Error ? error : new Error('The map did not open.'));
      });
    }

    return () => {
      closing.abort();
      map?.remove();
    };
  }, [label, shapes]);

  // A map that cannot open at all belongs on the page for problems.
  if (failure !== undefined) {
    throw failure;
  }
  return (
    <div className={styles.frame}>
      <div ref={container} className={styles.map} />
      {streetsMissing ? <output className={styles.missing}>Map details unavailable</output> : null}
    </div>
  );
}

function openMap(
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
    ...(bounds.isEmpty() ? {} : { bounds, fitBoundsOptions: { padding: 40, maxZoom: 19 } }),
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

function boundsOf({ lots, places, roads }: HoaShapes): LngLatBounds {
  const bounds = new LngLatBounds();
  for (const { shape } of [...lots, ...places, ...roads]) {
    for (const position of positionsOf(shape)) {
      bounds.extend(position);
    }
  }
  return bounds;
}

function positionsOf(shape: Shape) {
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
