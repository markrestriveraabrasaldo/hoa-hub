import { z } from 'zod';
import { apiDelete, apiGet, apiPost, apiPut } from '../../lib/api-client.ts';
import { listPath, pageOf } from '../../lib/paging.ts';
import { openInvite } from './invite-api.ts';
import { CHOICES_SHOWN } from '../../components/search-picker.tsx';

const named = z.object({ id: z.number(), name: z.string() });

const estate = named.extend({
  villageCount: z.number(),
  adminCount: z.number(),
  adminInvites: z.array(openInvite),
});
export type Estate = z.infer<typeof estate>;

const phase = named.extend({ hoa: named.nullable() });
export type Phase = z.infer<typeof phase>;

const village = named.extend({
  estate: named.nullable(),
  /** The HOA that owns the whole village. */
  hoa: named.nullable(),
  phases: z.array(phase),
});
export type Village = z.infer<typeof village>;

export const area = named.extend({ estateName: z.string().nullable() });
export type Area = z.infer<typeof area>;

/** Everything about estates and areas is loaded again after a change. */
export const AREAS_KEY = ['areas'];

/** The first 100 estates. An estate after those has a card only once it has a village. */
export function fetchEstates(signal: AbortSignal) {
  const query = new URLSearchParams({ page: '1', pageSize: '100' });
  return apiGet(`estates?${query.toString()}`, pageOf(estate), signal);
}

export function fetchVillages(page: number, signal: AbortSignal) {
  return apiGet(listPath('villages', page), pageOf(village), signal);
}

/** The villages and phases that belong to no HOA. */
export function searchFreeAreas(search: string, signal: AbortSignal) {
  const query = new URLSearchParams({ pageSize: String(CHOICES_SHOWN), search });
  return apiGet(`areas/free?${query.toString()}`, pageOf(area), signal);
}

export async function createEstate(name: string): Promise<void> {
  await apiPost('estates', { name });
}

export async function deleteEstate(estateId: number): Promise<void> {
  await apiDelete(`estates/${String(estateId)}`);
}

/** Deletes a village or a phase. */
export async function deleteArea(areaId: number): Promise<void> {
  await apiDelete(`areas/${String(areaId)}`);
}

export async function inviteEstateAdmin(input: { estateId: number; email: string }): Promise<void> {
  await apiPost(`estates/${String(input.estateId)}/admin-invites`, { email: input.email });
}

export async function createVillage(input: {
  name: string;
  estateId: number | null;
}): Promise<void> {
  await apiPost('villages', input);
}

export async function createPhase(input: { villageId: number; name: string }): Promise<void> {
  await apiPost(`villages/${String(input.villageId)}/phases`, { name: input.name });
}

export async function linkHoa(input: { areaId: number; hoaId: number | undefined }): Promise<void> {
  await apiPut(`areas/${String(input.areaId)}/hoa`, { hoaId: input.hoaId });
}

export async function unlinkHoa(areaId: number): Promise<void> {
  await apiDelete(`areas/${String(areaId)}/hoa`);
}

/** `Greenwoods Estate › WC Village 3, Phase 3A`. */
export function areaLabel({ name, estateName }: Area): string {
  return estateName === null ? name : `${estateName} › ${name}`;
}
