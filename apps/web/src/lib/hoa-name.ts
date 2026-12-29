import { z } from 'zod';
import { apiGet } from './api-client.ts';

/** The name of one HOA, for the support view of a Product Owner. */
export function fetchHoaName(hoaId: string, signal: AbortSignal) {
  return apiGet(`hoas/${encodeURIComponent(hoaId)}`, z.object({ name: z.string() }), signal);
}
