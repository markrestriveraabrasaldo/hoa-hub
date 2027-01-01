import { z } from 'zod';
import { apiGet, apiPut } from '../../lib/api-client.ts';
import { HOA_FEATURES, type HoaFeature } from '../../lib/hoa-features.ts';
import { listPath, pageOf } from '../../lib/paging.ts';

const STILL_OPEN = [
  'unpaid_bills',
  'payments_to_review',
  'credit_to_send_back',
  'active_passes',
  'passes_to_approve',
  'visitors_inside',
  'lots_on_map',
  'posts_showing',
  'people_with_notifications',
] as const;
const featureView = z.object({
  id: z.enum(HOA_FEATURES),
  isOn: z.boolean(),
  /** What stops when it is turned off, in counts. */
  open: z.array(z.object({ what: z.enum(STILL_OPEN), count: z.number() })),
});
export type FeatureView = z.infer<typeof featureView>;
export type StillOpen = FeatureView['open'][number];

const featureEvent = z.object({
  id: z.number(),
  at: z.coerce.date(),
  feature: z.enum(HOA_FEATURES),
  isOn: z.boolean(),
  actorName: z.string(),
});

const pathOf = (hoaId: string) => `hoas/${encodeURIComponent(hoaId)}/features`;

/** What one HOA can use, for a Product Owner. */
export async function fetchFeatures(hoaId: string, signal: AbortSignal) {
  const answer = z.object({ features: z.array(featureView) });
  return (await apiGet(pathOf(hoaId), answer, signal)).features;
}

export function fetchFeatureHistory(hoaId: string, page: number, signal: AbortSignal) {
  return apiGet(listPath(`${pathOf(hoaId)}/history`, page), pageOf(featureEvent), signal);
}

export async function switchFeature(input: {
  hoaId: string;
  feature: HoaFeature;
  isOn: boolean;
}): Promise<void> {
  await apiPut(`${pathOf(input.hoaId)}/${input.feature}`, { isOn: input.isOn });
}
