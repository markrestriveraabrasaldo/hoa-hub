import { z } from 'zod';
import { apiDelete, apiGet, apiPatch, apiPost, readJson } from '../../lib/api-client.ts';
import { listPath, pageOf } from '../../lib/paging.ts';
import { area } from './area-api.ts';
import { openInvite } from './invite-api.ts';
import { CHOICES_SHOWN } from '../../components/search-picker.tsx';

const hoaSummary = z.object({ id: z.number(), name: z.string(), adminCount: z.number() });
export type HoaChoice = Pick<z.infer<typeof hoaSummary>, 'id' | 'name'>;
/** With the estates that its villages and phases are in. */
const hoaInList = hoaSummary.extend({ estates: z.array(z.string()) });
export type HoaInList = z.infer<typeof hoaInList>;
const hoaDetails = hoaSummary.extend({
  createdAt: z.coerce.date(),
  joinLink: z.string(),
  /** What is on. One that this version does not know can be among them. */
  features: z.array(z.string()),
  areas: z.array(area),
  adminInvites: z.array(openInvite),
});
export type HoaDetails = z.infer<typeof hoaDetails>;
const createdHoa = z.object({ id: z.number(), emailSent: z.boolean() });
export const lot = z.object({ id: z.number(), name: z.string() });
export type Lot = z.infer<typeof lot>;
/** The village or phase a lot is in. */
export const place = z.object({ id: z.number(), name: z.string() });
/** A lot as an HOA Admin sees it. `area` is empty while the lot still needs one. */
const adminLot = lot.extend({ area: place.nullable() });
export type AdminLot = z.infer<typeof adminLot>;

export function fetchHoas(page: number, signal: AbortSignal) {
  return apiGet(listPath('hoas', page), pageOf(hoaInList), signal);
}

export function searchHoas(search: string, signal: AbortSignal) {
  const query = new URLSearchParams({ pageSize: String(CHOICES_SHOWN), search });
  return apiGet(`hoas?${query.toString()}`, pageOf(hoaSummary), signal);
}

export function fetchHoa(id: string, signal: AbortSignal) {
  return apiGet(`hoas/${encodeURIComponent(id)}`, hoaDetails, signal);
}

export async function createHoa(input: {
  name: string;
  adminEmail: string;
  areaId: number | undefined;
}) {
  return createdHoa.parse(await readJson(await apiPost('hoas', input)));
}

export async function deleteHoa(id: string): Promise<void> {
  await apiDelete(`hoas/${encodeURIComponent(id)}`);
}

export async function inviteFirstAdmin(input: { hoaId: string; email: string }): Promise<void> {
  await apiPost(`hoas/${encodeURIComponent(input.hoaId)}/admin-invites`, { email: input.email });
}

export function fetchLots(search: string, page: number, signal: AbortSignal) {
  return apiGet(listPath('lots', page, { search }), pageOf(adminLot), signal);
}

/** The villages and phases the caller's HOA can put its lots in. */
export function fetchPlaces(signal: AbortSignal) {
  return apiGet('lots/areas?pageSize=100', pageOf(place), signal);
}

export interface LotInput {
  readonly name: string;
  /** Left out when the HOA has only one place, or when none was picked. */
  readonly areaId: number | undefined;
}

export async function addLot(input: LotInput): Promise<void> {
  await apiPost('lots', input);
}

export async function changeLot({ id, ...input }: LotInput & { id: number }): Promise<void> {
  await apiPatch(`lots/${String(id)}`, input);
}

export async function removeLot(id: number): Promise<void> {
  await apiDelete(`lots/${String(id)}`);
}
