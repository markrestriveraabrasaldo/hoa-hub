import { z } from 'zod';

/**
 * Where the street map comes from. This is the one setting for it (add-map,
 * design Decision 1): the address of a MapLibre style whose tiles follow the
 * OpenMapTiles layout, as OpenFreeMap's and self-hosted copies of it do. Only
 * its tiles are used. How the streets look is in `map-style.ts`.
 */
export const BASE_MAP_URL: string =
  import.meta.env.VITE_MAP_STYLE_URL ?? 'https://tiles.openfreemap.org/styles/positron';

const TIMEOUT_MS = 10_000;

const styleSchema = z.object({
  sources: z.record(
    z.string(),
    z.object({
      type: z.string(),
      url: z.url().optional(),
      tiles: z.array(z.string()).optional(),
      minzoom: z.number().optional(),
      maxzoom: z.number().optional(),
      attribution: z.string().optional(),
    }),
  ),
});

/** The street tiles, ready to be a source in a MapLibre style. */
export interface StreetTiles {
  readonly type: 'vector';
  readonly url?: string;
  readonly tiles?: string[];
  readonly minzoom?: number;
  readonly maxzoom?: number;
  readonly attribution?: string;
}

/** Asks the tile provider where its street tiles are. Throws when it cannot be reached. */
export async function loadStreetTiles(signal: AbortSignal): Promise<StreetTiles> {
  const response = await fetch(BASE_MAP_URL, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
    // The provider learns no more than it has to.
    credentials: 'omit',
    referrerPolicy: 'origin',
  });
  if (!response.ok) {
    throw new Error(`The street map answered with ${response.status}.`);
  }
  const { sources } = styleSchema.parse(await response.json());
  const streets = Object.values(sources).find(({ type }) => type === 'vector');
  if (streets === undefined) {
    throw new Error('The street map has no street tiles.');
  }
  return { ...streets, type: 'vector' };
}
