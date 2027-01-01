import { z } from 'zod';
import { apiGet, apiPost } from '../../lib/api-client.ts';
import { listPath, pageOf } from '../../lib/paging.ts';
import { REFUSAL_REASONS } from './scans-api.ts';

const common = z.object({
  id: z.number(),
  at: z.iso.datetime(),
  /** It came in after the person last opened the list. */
  isNew: z.boolean(),
});

const passNews = common.extend({
  kind: z.enum([
    'checked_in',
    'checked_out',
    'entry_refused',
    'pass_approved',
    'pass_rejected',
    'pass_not_approved',
    'scans_paused',
  ]),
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
export type PassNews = z.infer<typeof passNews>;

const money = common.extend({ amount: z.number(), currency: z.string() });
const moneyNews = z.discriminatedUnion('kind', [
  // `claimed` is what the member had sent in.
  money.extend({
    kind: z.literal('payment_approved'),
    paymentId: z.number(),
    claimed: z.number(),
  }),
  money.extend({ kind: z.enum(['payment_rejected', 'payment_reversed']), paymentId: z.number() }),
  money.extend({ kind: z.enum(['refund_recorded', 'refund_reversed']) }),
  // How many bills, what is owed on them together, and since when the oldest is.
  money.extend({ kind: z.literal('bills_overdue'), bills: z.number(), dueOn: z.string() }),
]);
export type MoneyNews = z.infer<typeof moneyNews>;

/** A Product Owner put a new privacy policy or new terms live, and chose to tell everyone (add-public-pages). */
const siteNews = common.extend({ kind: z.literal('pages_changed') });
export type SiteNews = z.infer<typeof siteNews>;

/** The HOA office posted an announcement (add-announcements). The title is the one the post has now. */
const postNews = common.extend({
  kind: z.literal('announcement'),
  announcementId: z.number(),
  title: z.string(),
  isImportant: z.boolean(),
});
export type PostNews = z.infer<typeof postNews>;

const news = z.discriminatedUnion('kind', [passNews, moneyNews, siteNews, postNews]);
export type News = z.infer<typeof news>;

export function isAboutMoney(item: News): item is MoneyNews {
  return 'amount' in item;
}

const newsPage = pageOf(news).extend({ timeZone: z.string() });

/** The person has seen these, up to the newest that was on their screen. */
export async function markNewsSeen(upToId: number): Promise<void> {
  await apiPost('notifications/seen', { upToId });
}

/** What the signed-in person was told, the newest first. */
export function fetchNews(page: number, signal: AbortSignal) {
  return apiGet(listPath('notifications', page), newsPage, signal);
}
