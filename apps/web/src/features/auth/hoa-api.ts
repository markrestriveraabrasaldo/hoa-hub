import { z } from 'zod';
import { apiDelete, apiGet, apiPatch, apiPost, readJson } from '../../lib/api-client.ts';

/** How many rows of a list are shown at a time. */
export const PAGE_SIZE = 50;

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
const hoaDetails = hoaSummary.extend({
  createdAt: z.coerce.date(),
  joinLink: z.string(),
  adminInvites: z.array(openInvite),
});
const createdHoa = z.object({ id: z.number(), emailSent: z.boolean() });
export const lot = z.object({ id: z.number(), name: z.string() });
export type Lot = z.infer<typeof lot>;
const inviteDetails = z.object({ hoaName: z.string(), role: inviteRole, email: z.string() });

export function pageOf<T extends z.ZodType>(item: T) {
  return z.object({ items: z.array(item), total: z.number() });
}

export function listPath(path: string, page: number, more: Record<string, string> = {}): string {
  const query = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE), ...more });
  return `${path}?${query.toString()}`;
}

export function fetchHoas(page: number, signal: AbortSignal) {
  return apiGet(listPath('hoas', page), pageOf(hoaSummary), signal);
}

export function fetchHoa(id: string, signal: AbortSignal) {
  return apiGet(`hoas/${encodeURIComponent(id)}`, hoaDetails, signal);
}

export async function createHoa(input: { name: string; adminEmail: string }) {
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
  return apiGet(listPath('lots', page, { search }), pageOf(lot), signal);
}

export async function addLot(name: string): Promise<void> {
  await apiPost('lots', { name });
}

export async function renameLot(input: { id: number; name: string }): Promise<void> {
  await apiPatch(`lots/${String(input.id)}`, { name: input.name });
}

export async function removeLot(id: number): Promise<void> {
  await apiDelete(`lots/${String(id)}`);
}
