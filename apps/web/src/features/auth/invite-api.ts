import { z } from 'zod';
import { apiGet, apiPost, readJson } from '../../lib/api-client.ts';
import { listPath, pageOf } from '../../lib/paging.ts';

const inviteRole = z.enum(['hoa_admin', 'estate_admin', 'security']);
export type InviteRole = z.infer<typeof inviteRole>;

export const openInvite = z.object({
  id: z.number(),
  email: z.string(),
  role: inviteRole,
  expiresAt: z.coerce.date(),
  expired: z.boolean(),
  emailSent: z.boolean(),
});
export type OpenInvite = z.infer<typeof openInvite>;

const inviteDetails = z.object({
  organisation: z.string(),
  role: z.enum([...inviteRole.options, 'product_owner']),
  email: z.string(),
  /** How the person with this link takes it: with a new account, or with the one that the email has. */
  accept: z.enum(['new_password', 'sign_in', 'needs_own_email', 'not_possible']),
});
export type InviteDetails = z.infer<typeof inviteDetails>;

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

/** With the account that is signed in. The HOA is open on this device after it. */
export async function acceptSignedIn(token: string): Promise<void> {
  await apiPost('invites/accept-signed-in', { token });
}

export async function acceptInvite(input: {
  token: string;
  name: string;
  password: string;
}): Promise<void> {
  await apiPost('invites/accept', input);
}
