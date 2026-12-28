import type { Map as MapLibreMap } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { loadStreetTiles } from './base-map.ts';
import styles from './hoa-map.module.css';
import { hoaMapStyle, type HoaShapes, readMapColors } from './map-style.ts';
import { boundsOf, loadMapFonts, openMap } from './open-map.ts';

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
      await loadMapFonts();
      if (closing.signal.aborted) {
        return;
      }
      const colors = readMapColors(element);
      map = openMap(
        element,
        label,
        boundsOf(shapes),
        hoaMapStyle(colors, shapes),
        setStreetsMissing,
      );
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
      <div className={styles.notes}>
        {streetsMissing ? (
          <output className={styles.missing}>Map details unavailable</output>
        ) : null}
      </div>
    </div>
  );
}
