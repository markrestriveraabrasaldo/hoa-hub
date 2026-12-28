import { z } from 'zod';
import { apiDelete, apiGet, apiPatch, apiPost, readJson } from '../../lib/api-client.ts';
import { listPath, pageOf } from '../../lib/paging.ts';
import { area } from './area-api.ts';
import { CHOICES_SHOWN } from './search-picker.tsx';

const inviteRole = z.enum(['hoa_admin', 'security']);
export type InviteRole = z.infer<typeof inviteRole>;

const openInvite = z.object({
  id: z.number(),
  email: z.string(),
  role: inviteRole,
  expiresAt: z.coerce.date(),
  expired: z.boolean(),
  emailSent: z.boolean(),
});
export type OpenInvite = z.infer<typeof openInvite>;

const hoaSummary = z.object({ id: z.number(), name: z.string(), adminCount: z.number() });
export type HoaChoice = Pick<z.infer<typeof hoaSummary>, 'id' | 'name'>;
const hoaDetails = hoaSummary.extend({
  createdAt: z.coerce.date(),
  joinLink: z.string(),
  areas: z.array(area),
  adminInvites: z.array(openInvite),
});
const createdHoa = z.object({ id: z.number(), emailSent: z.boolean() });
export const lot = z.object({ id: z.number(), name: z.string() });
export type Lot = z.infer<typeof lot>;
/** The village or phase a lot is in. */
const place = z.object({ id: z.number(), name: z.string() });
/** A lot as an HOA Admin sees it. `area` is empty while the lot still needs one. */
const adminLot = lot.extend({ area: place.nullable() });
export type AdminLot = z.infer<typeof adminLot>;
const inviteDetails = z.object({ hoaName: z.string(), role: inviteRole, email: z.string() });

export function fetchHoas(page: number, signal: AbortSignal) {
  return apiGet(listPath('hoas', page), pageOf(hoaSummary), signal);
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

export async function inviteFirstAdmin(input: { hoaId: string; email: string }): Promise<void> {
  await apiPost(`hoas/${encodeURIComponent(input.hoaId)}/admin-invites`, { email: input.email });
}

export function fetchInvites(page: number, signal: AbortSignal) {
  return apiGet(listPath('invites', page), pageOf(openInvite), signal);
}

export async function sendInvite(input: { email: string; role: string }): Promise<void> {
  await apiPost('invites', input);
}

/** Asked with a POST, so the link's secret stays out of the address. */
export async function lookUpInvite(token: string) {
  return inviteDetails.parse(await readJson(await apiPost('invites/look-up', { token })));
}

export async function acceptInvite(input: {
  token: string;
  name: string;
  password: string;
}): Promise<void> {
  await apiPost('invites/accept', input);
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
