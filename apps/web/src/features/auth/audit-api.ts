import { z } from 'zod';
import { apiGet } from '../../lib/api-client.ts';
import { listPath, pageOf } from './hoa-api.ts';

const auditEntry = z.object({
  id: z.number(),
  at: z.coerce.date(),
  action: z.enum([
    'account_locked_out',
    'password_reset',
    'invite_sent',
    'invite_accepted',
    'member_approved',
    'member_rejected',
    'residency_changed',
    'member_removed',
    'details_erased',
    'support_members_viewed',
    'support_member_viewed',
  ]),
  actorName: z.string().nullable(),
  actorIsSupport: z.boolean(),
  personName: z.string().nullable(),
  personErased: z.boolean(),
  lotName: z.string().nullable(),
  invitedEmail: z.string().nullable(),
  role: z.enum(['hoa_admin', 'hoa_member', 'security']).nullable(),
  residency: z.enum(['owner', 'tenant']).nullable(),
});
export type AuditEntry = z.infer<typeof auditEntry>;

export function fetchAuditTrail(page: number, signal: AbortSignal) {
  return apiGet(listPath('audit-trail', page), pageOf(auditEntry), signal);
}
