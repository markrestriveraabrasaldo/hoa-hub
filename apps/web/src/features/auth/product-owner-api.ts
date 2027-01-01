import { z } from 'zod';
import { apiDelete, apiGet, apiPost } from '../../lib/api-client.ts';
import { listPath, pageOf } from '../../lib/paging.ts';
import { openInvite } from './invite-api.ts';

/** Everything about Product Owners starts with this key, so that one change loads all of it again. */
export const PRODUCT_OWNERS_KEY = ['product-owners'];

const productOwner = z.object({
  id: z.number(),
  name: z.string(),
  email: z.string(),
  isYou: z.boolean(),
  addedAt: z.coerce.date(),
  addedByName: z.string().nullable(),
});
export type ProductOwner = z.infer<typeof productOwner>;

const productOwnerInvite = openInvite.omit({ role: true });
export type ProductOwnerInvite = z.infer<typeof productOwnerInvite>;

const productOwners = z.object({
  owners: z.array(productOwner),
  invites: z.array(productOwnerInvite),
});

const productOwnerEvent = z.object({
  id: z.number(),
  at: z.coerce.date(),
  action: z.enum([
    'first_product_owner_added',
    'product_owner_invited',
    'product_owner_invite_cancelled',
    'product_owner_joined',
    'product_owner_removed',
  ]),
  actorName: z.string().nullable(),
  personName: z.string().nullable(),
  invitedEmail: z.string().nullable(),
});
export type ProductOwnerEvent = z.infer<typeof productOwnerEvent>;

export function fetchProductOwners(signal: AbortSignal) {
  return apiGet('product-owners', productOwners, signal);
}

export function fetchProductOwnerHistory(page: number, signal: AbortSignal) {
  return apiGet(listPath('product-owners/history', page), pageOf(productOwnerEvent), signal);
}

/** Inviting the same person again is how an invite is sent again. */
export async function inviteProductOwner(input: { email: string; code: string }): Promise<void> {
  await apiPost('product-owners/invites', input);
}

export async function cancelProductOwnerInvite({ id }: ProductOwnerInvite): Promise<void> {
  await apiDelete(`product-owners/invites/${String(id)}`);
}

export async function removeProductOwner({
  id,
  code,
}: {
  id: number;
  code: string;
}): Promise<void> {
  await apiPost(`product-owners/${String(id)}/remove`, { code });
}
