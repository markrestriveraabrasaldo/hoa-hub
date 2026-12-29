import { z } from 'zod';
import { apiGet, apiPost, readJson } from '../../lib/api-client.ts';
import { CHOICES_SHOWN } from '../../components/search-picker.tsx';
import { pageOf } from '../../lib/paging.ts';

const lot = z.object({ id: z.number(), name: z.string(), hoaName: z.string() });
export type LogbookLot = z.infer<typeof lot>;

const visit = z.object({
  visitorName: z.string(),
  gate: z.string(),
  lotName: z.string(),
  hoaName: z.string(),
  cameInAt: z.iso.datetime(),
  leftAt: z.iso.datetime().nullable(),
  timeZone: z.string(),
});
export type LogbookVisit = z.infer<typeof visit>;

export interface LogbookInput {
  readonly gateId: number;
  readonly lotId: number | null;
  readonly visitorName: string;
  /** As the clock at the gate showed it. */
  readonly cameInAt: string;
  /** Empty when the logbook does not say. */
  readonly leftAt: string | null;
}

/** The lots that a visit at this gate can be for. */
export function searchLogbookLots(gateId: number, search: string, signal: AbortSignal) {
  const query = new URLSearchParams({
    gateId: String(gateId),
    pageSize: String(CHOICES_SHOWN),
    search,
  });
  return apiGet(`logbook/lots?${query.toString()}`, pageOf(lot), signal);
}

/** Adds a visit from the paper logbook. With the same `requestKey` it is saved once. */
export async function addLogbookVisit(
  input: LogbookInput & { readonly requestKey: string },
): Promise<LogbookVisit> {
  return visit.parse(await readJson(await apiPost('logbook', input)));
}
