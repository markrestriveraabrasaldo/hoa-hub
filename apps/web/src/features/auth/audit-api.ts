import { z } from 'zod';
import { apiGet } from '../../lib/api-client.ts';
import { listPath, pageOf } from '../../lib/paging.ts';

const common = z.object({
  id: z.number(),
  at: z.coerce.date(),
  actorName: z.string().nullable(),
  actorIsSupport: z.boolean(),
  personName: z.string().nullable(),
  personErased: z.boolean(),
  lotName: z.string().nullable(),
  invitedEmail: z.string().nullable(),
  role: z.enum(['hoa_admin', 'hoa_member', 'estate_admin', 'security']).nullable(),
  residency: z.enum(['owner', 'tenant']).nullable(),
});

const personEntry = common.extend({
  action: z.enum([
    'account_locked_out',
    'password_changed',
    'password_reset',
    'sign_in_code_set_up',
    'sign_in_code_locked',
    'sign_in_code_turned_off',
    'invite_sent',
    'invite_accepted',
    'member_approved',
    'member_rejected',
    'residency_changed',
    'member_removed',
    'details_erased',
    'support_members_viewed',
    'support_member_viewed',
    'map_editing_taken_over',
    'map_edited_by_support',
    'contact_details_changed',
  ]),
});
/** Something about people and access, or about who edits the map. */
export type PersonEntry = z.infer<typeof personEntry>;

// What a payment action changed. Amounts are in centavos.
const paymentEntry = z.discriminatedUnion('action', [
  common.extend({
    action: z.literal('dues_amount_changed'),
    details: z.object({ from: z.number().nullable(), to: z.number(), currency: z.string() }),
  }),
  common.extend({
    action: z.literal('currency_changed'),
    details: z.object({ from: z.string(), to: z.string() }),
  }),
  common.extend({
    action: z.literal('partial_payments_changed'),
    details: z.object({ to: z.boolean() }),
  }),
  common.extend({ action: z.literal('payment_details_changed') }),
  common.extend({
    action: z.literal('lot_amount_set'),
    details: z.object({ to: z.number(), currency: z.string(), startsOn: z.string() }),
  }),
  common.extend({ action: z.literal('lot_amount_removed') }),
  common.extend({
    action: z.literal('charge_added'),
    details: z.object({
      amount: z.number(),
      currency: z.string(),
      dueOn: z.string(),
    }),
  }),
  common.extend({ action: z.enum(['support_payments_viewed', 'support_receipt_viewed']) }),
  common.extend({
    action: z.enum(['payment_recorded', 'refund_recorded']),
    details: z.object({ amount: z.number(), currency: z.string() }),
  }),
  common.extend({
    action: z.enum(['payment_reversed', 'refund_reversed']),
    details: z.object({ amount: z.number(), currency: z.string(), reason: z.string() }),
  }),
  common.extend({
    action: z.literal('payment_approved'),
    details: z.object({ claimed: z.number(), received: z.number(), currency: z.string() }),
  }),
  common.extend({
    action: z.literal('payment_rejected'),
    details: z.object({ claimed: z.number(), currency: z.string(), reason: z.string() }),
  }),
]);
/** Something about dues and payments. */
export type PaymentEntry = z.infer<typeof paymentEntry>;

const mapEntry = z.discriminatedUnion('action', [
  common.extend({
    action: z.literal('map_published'),
    details: z.object({ version: z.number() }),
  }),
  common.extend({
    action: z.literal('map_restored'),
    details: z.object({ version: z.number(), from: z.number() }),
  }),
  common.extend({
    action: z.literal('map_lots_added'),
    details: z.object({ count: z.number(), first: z.string(), last: z.string() }),
  }),
]);
/** A new version of the map, or lots that were added with it. */
export type MapEntry = z.infer<typeof mapEntry>;

const areaEntry = common.extend({
  action: z.enum(['phase_created', 'area_linked', 'area_unlinked']),
  details: z.object({ area: z.string() }),
});
/** A change to the villages and phases the HOA owns. */
export type AreaEntry = z.infer<typeof areaEntry>;

const gateEntry = z.discriminatedUnion('action', [
  common.extend({
    action: z.enum(['gate_created', 'guard_assigned', 'guard_unassigned']),
    details: z.object({ gate: z.string() }),
  }),
  common.extend({
    action: z.literal('gate_renamed'),
    details: z.object({ gate: z.string(), from: z.string() }),
  }),
  common.extend({
    action: z.literal('gate_kind_changed'),
    details: z.object({ gate: z.string(), kind: z.enum(['outer', 'village']) }),
  }),
  common.extend({
    action: z.literal('gate_coverage_changed'),
    details: z.object({
      gate: z.string(),
      added: z.array(z.string()),
      removed: z.array(z.string()),
    }),
  }),
]);
/** A change to the gates of the HOA or the estate, or to who works at them. */
export type GateEntry = z.infer<typeof gateEntry>;

const passEntry = z.discriminatedUnion('action', [
  common.extend({
    action: z.enum([
      'pass_approved',
      'pass_rejected',
      'pass_cancelled',
      'pass_paused',
      'pass_resumed',
    ]),
    details: z.object({ type: z.string() }),
  }),
  common.extend({
    action: z.literal('pass_refused'),
    details: z.object({
      type: z.string(),
      gate: z.string(),
      reason: z.enum(['name_mismatch', 'no_id', 'too_many_people', 'refused_id_check', 'other']),
    }),
  }),
  common.extend({
    action: z.literal('logbook_visit_added'),
    details: z.object({ gate: z.string(), lot: z.string(), day: z.string() }),
  }),
  common.extend({
    action: z.literal('support_gate_log_viewed'),
    details: z.object({ day: z.string() }),
  }),
  common.extend({
    action: z.literal('pass_limit_changed'),
    details: z.object({ from: z.number(), to: z.number() }),
  }),
  common.extend({
    action: z.literal('pass_approval_changed'),
    details: z.object({ added: z.array(z.string()), removed: z.array(z.string()) }),
  }),
]);
/** What an admin or a guard decided about a gate pass, a visit from the paper logbook, a look at the gate log, or about which ones need approval and how many a lot can have. */
export type PassEntry = z.infer<typeof passEntry>;

/** What an admin did with an announcement. The trail holds no title and no text. */
const announcementEntry = z.discriminatedUnion('action', [
  common.extend({
    action: z.literal('announcement_posted'),
    details: z.object({
      important: z.boolean(),
      /** What the phases and blocks it is for were called. Left out for everyone or all residents. */
      places: z.string().optional(),
      guardsSee: z.boolean().optional(),
    }),
  }),
  common.extend({
    action: z.enum([
      'announcement_edited',
      'announcement_pinned',
      'announcement_unpinned',
      'announcement_ended',
      'announcement_shown_again',
      'announcement_deleted',
      'support_announcements_viewed',
    ]),
  }),
]);
export type AnnouncementEntry = z.infer<typeof announcementEntry>;

const auditEntry = z.discriminatedUnion('action', [
  personEntry,
  announcementEntry,
  paymentEntry,
  mapEntry,
  areaEntry,
  gateEntry,
  passEntry,
]);
export type AuditEntry = z.infer<typeof auditEntry>;

export function fetchAuditTrail(page: number, signal: AbortSignal) {
  return apiGet(listPath('audit-trail', page), pageOf(auditEntry), signal);
}
