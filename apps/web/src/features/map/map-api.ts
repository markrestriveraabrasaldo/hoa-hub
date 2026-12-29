import { z } from 'zod';
import { apiGet, apiPost } from '../../lib/api-client.ts';
import { DUES_STATUSES } from './dues.ts';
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
      roads: z.array(z.object({ key: z.string(), name: z.string().nullable(), shape: lineShape })),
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

const lotRoute = z.object({
  gate: z.object({ key: z.string(), name: z.string() }).nullable(),
  /** `straight` when no road leads there. */
  kind: z.enum(['along_roads', 'straight', 'no_gate']),
  line: lineShape.nullable(),
});
export type LotRoute = z.infer<typeof lotRoute>;

/** The way to a lot from this gate, or from the main gate. For guards and admins only. */
export function fetchRoute(
  hoaId: number,
  lotKey: string,
  gateKey: string | null,
  signal: AbortSignal,
): Promise<LotRoute> {
  const from = gateKey === null ? '' : `?${new URLSearchParams({ from: gateKey }).toString()}`;
  return apiGet(`${path(hoaId)}/lots/${encodeURIComponent(lotKey)}/route${from}`, lotRoute, signal);
}

const link = z.object({ url: z.string() });

const duesView = z.object({
  lots: z.array(z.object({ key: z.string(), lotId: z.number(), status: z.enum(DUES_STATUSES) })),
});
export type DuesView = z.infer<typeof duesView>;

/** How each lot on the map is doing with its bills. For the HOA's admins only. */
export function fetchDuesView(hoaId: number, signal: AbortSignal): Promise<DuesView> {
  return apiGet(`${path(hoaId)}/dues`, duesView, signal);
}

const lotPanel = z.object({
  /** In whole centavos. */
  balance: z.number(),
  currency: z.string(),
  members: z.array(
    z.object({ name: z.string(), residency: z.enum(['owner', 'tenant']).nullable() }),
  ),
});
export type LotPanel = z.infer<typeof lotPanel>;

/** Who lives in a lot and what it owes. For the HOA's admins only. */
export function fetchLotPanel(
  hoaId: number,
  lotId: number,
  signal: AbortSignal,
): Promise<LotPanel> {
  return apiGet(`${path(hoaId)}/dues/lots/${String(lotId)}`, lotPanel, signal);
}

/** An address that shows the photo of a place, for a minute. */
export async function placePhotoLink(
  hoaId: number,
  placeKey: string,
  signal: AbortSignal,
): Promise<string> {
  return (await apiGet(`${path(hoaId)}/places/${placeKey}/photo`, link, signal)).url;
}

const visitorMap = z.object({
  map: z
    .object({
      gate: z.object({ name: z.string(), shape: pointShape }).nullable(),
      lot: z.object({ name: z.string(), shape: lotShape }),
      route: lotRoute.pick({ kind: true, line: true }),
    })
    .nullable(),
});
export type VisitorMap = NonNullable<z.infer<typeof visitorMap>['map']>;

/** The gate, the way and the one lot a visitor's link opens. The token is in the body, never in the address. */
export async function openVisitorMap(token: string): Promise<z.infer<typeof visitorMap>> {
  const response = await apiPost('visitor-map', { token });
  return visitorMap.parse(await response.json());
}

/** The same for a guard, after a check-in at their gate. The key is the one the phone made up for it. */
export function fetchGuardWay(
  checkInKey: string,
  signal: AbortSignal,
): Promise<z.infer<typeof visitorMap>> {
  return apiGet(`check-ins/${checkInKey}/way`, visitorMap, signal);
}
