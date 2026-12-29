import { z } from 'zod';
import { apiGet } from '../../lib/api-client.ts';
import { listPath, pageOf } from '../../lib/paging.ts';
import { REFUSAL_REASONS } from './scans-api.ts';

const news = z.object({
  id: z.number(),
  kind: z.enum([
    'checked_in',
    'checked_out',
    'entry_refused',
    'pass_approved',
    'pass_rejected',
    'pass_not_approved',
    'scans_paused',
  ]),
  at: z.iso.datetime(),
  gate: z.string().nullable(),
  /** Only for `scans_paused`. */
  guard: z.string().nullable(),
  /** Empty when it is not about a pass. */
  passId: z.number().nullable(),
  visitorName: z.string().nullable(),
  people: z.number().nullable(),
  /** Why a guard refused entry. The note says what `other` was. */
  reason: z.enum(REFUSAL_REASONS.map(({ value }) => value)).nullable(),
  note: z.string().nullable(),
  /** Why an admin rejected the pass. */
  rejectionReason: z.string().nullable(),
});
export type News = z.infer<typeof news>;

const newsPage = pageOf(news).extend({ timeZone: z.string() });

/** What the signed-in person was told, the newest first. */
export function fetchNews(page: number, signal: AbortSignal) {
  return apiGet(listPath('notifications', page), newsPage, signal);
}
