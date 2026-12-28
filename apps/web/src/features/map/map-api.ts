import { z } from 'zod';
import { apiGet } from '../../lib/api-client.ts';
import { lineShape, lotShape, PLACE_TYPES, pointShape } from './shapes.ts';

const publishedLot = z.object({
  key: z.string(),
  name: z.string(),
  street: z.string().nullable(),
  shape: lotShape,
});
export type PublishedLot = z.infer<typeof publishedLot>;

const publishedPlace = z.object({
  key: z.string(),
  type: z.enum(PLACE_TYPES),
  name: z.string(),
  openingHours: z.string().nullable(),
  note: z.string().nullable(),
  hasPhoto: z.boolean(),
  shape: pointShape,
});
export type PublishedPlace = z.infer<typeof publishedPlace>;

const publishedMap = z.object({
  map: z
    .object({
      lots: z.array(publishedLot),
      places: z.array(publishedPlace),
      roads: z.array(z.object({ key: z.string(), shape: lineShape })),
    })
    .nullable(),
  homeKey: z.string().nullable(),
});
export type PublishedMap = z.infer<typeof publishedMap>;

const path = (hoaId: number) => `hoas/${String(hoaId)}/map`;

/** The map the HOA published last, and which lot is the caller's own. */
export function fetchMap(hoaId: number, signal: AbortSignal): Promise<PublishedMap> {
  return apiGet(path(hoaId), publishedMap, signal);
}

const link = z.object({ url: z.string() });

/** An address that shows the photo of a place, for a minute. */
export async function placePhotoLink(
  hoaId: number,
  placeKey: string,
  signal: AbortSignal,
): Promise<string> {
  return (await apiGet(`${path(hoaId)}/places/${placeKey}/photo`, link, signal)).url;
}
