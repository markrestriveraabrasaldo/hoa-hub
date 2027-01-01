import type { HoaFeature } from '../auth/hoa-features.js';
import type { HoaRole } from '../auth/auth.schema.js';
import type {
  AnnouncementNews,
  GateNews,
  MoneyNews,
  SiteNews,
} from '../notifications/notifications.schema.js';
import type { PushGroup } from './push.schema.js';

type SavedNews = GateNews | MoneyNews | SiteNews | AnnouncementNews;
export type NewsKind = SavedNews['kind'];

/** The little that a notification may say besides what kind of news it is. Nothing of a visitor, and no amount. */
export interface NewsFacts {
  /** The gate it happened at, when the news is about a gate. */
  readonly gateName: string | null;
  /** The pass it is about, for where the tap leads. */
  readonly passId: number | null;
  /** The title of the post, and whether it is Important. */
  readonly postTitle: string | null;
  readonly postIsImportant: boolean;
}

export interface NewsWords {
  readonly body: string;
  /** A path of the app. */
  readonly path: string;
  readonly tag: string;
}

interface KindRules {
  /** The group the person can turn off. News without one always goes out. */
  readonly group: PushGroup | null;
  /** The feature of the HOA the news belongs to. */
  readonly feature: HoaFeature | null;
  /** News of a gate is sent once and kept for an hour. The rest is tried again for a day. */
  readonly isOfTheMoment: boolean;
  readonly words: (news: SavedNews, facts: NewsFacts, role: HoaRole) => NewsWords;
}

const at = (gateName: string | null): string => (gateName === null ? '' : ` at ${gateName}`);
const passPage = (role: HoaRole, passId: number | null): string => {
  const list = role === 'hoa_admin' ? '/gate-passes' : '/passes';
  return passId === null ? list : `${list}/${String(passId)}`;
};
const passTag = (passId: number | null): string =>
  passId === null ? 'passes' : `pass-${String(passId)}`;

const gate = (say: (gateName: string | null) => string): KindRules => ({
  group: 'visitors',
  feature: 'gate_passes',
  isOfTheMoment: true,
  words: (_news, { gateName, passId }, role) => ({
    body: say(gateName),
    path: passPage(role, passId),
    tag: passTag(passId),
  }),
});
const pass = (body: string): KindRules => gate(() => body);
const paymentIdOf = (news: SavedNews): number | null =>
  'paymentId' in news ? news.paymentId : null;
const payment = (body: string): KindRules => ({
  group: 'payments',
  feature: 'dues',
  isOfTheMoment: false,
  words: (news) => {
    const paymentId = paymentIdOf(news);
    return paymentId === null
      ? { body, path: '/bills/payments', tag: 'payments' }
      : {
          body,
          path: `/bills/payments/${String(paymentId)}`,
          tag: `payment-${String(paymentId)}`,
        };
  },
});

/**
 * What each kind of news says on a phone (Decision 4). A locked screen shows
 * it, so a sentence is fixed for its kind and never reads the name of a
 * visitor, a plate, a note, a reason, an amount or the text of a post. A new
 * kind of news does not build until it has a line here.
 */
export const PUSH_RULES: Readonly<Record<NewsKind, KindRules>> = {
  checked_in: gate((gateName) => `Your visitor checked in${at(gateName)}.`),
  checked_out: gate((gateName) => `Your visitor checked out${at(gateName)}.`),
  entry_refused: gate((gateName) => `Your visitor was refused entry${at(gateName)}.`),
  pass_approved: pass('Your pass was approved.'),
  pass_rejected: pass('Your pass was rejected.'),
  pass_not_approved: pass('Your pass was not approved in time.'),
  scans_paused: {
    group: 'visitors',
    feature: 'gate_passes',
    isOfTheMoment: true,
    words: (_news, { gateName }) => ({
      body: `Scanning was paused${at(gateName)}.`,
      path: '/notifications',
      tag: 'scans-paused',
    }),
  },
  payment_approved: payment('Your payment was approved.'),
  payment_rejected: payment('Your payment was rejected.'),
  payment_reversed: payment('Your payment was reversed.'),
  refund_recorded: payment('Your refund was sent.'),
  refund_reversed: payment('Your refund was reversed.'),
  bills_overdue: {
    group: 'payments',
    feature: 'dues',
    isOfTheMoment: false,
    words: () => ({ body: 'You have overdue bills.', path: '/bills', tag: 'bills-overdue' }),
  },
  announcement: {
    group: 'announcements',
    feature: 'announcements',
    isOfTheMoment: false,
    words: (news, { postTitle, postIsImportant }) => {
      const id = 'announcementId' in news ? String(news.announcementId) : '';
      const title = postTitle ?? 'New announcement';
      return {
        body: postIsImportant ? `Important: ${title}` : title,
        path: `/announcements/${id}`,
        tag: `post-${id}`,
      };
    },
  },
  pages_changed: {
    group: null,
    feature: null,
    isOfTheMoment: false,
    words: () => ({
      body: 'The privacy policy and the terms were changed.',
      path: '/privacy',
      tag: 'pages-changed',
    }),
  },
};

/** News that is only useful now. It is sent before anything else that waits. */
export const KINDS_OF_THE_MOMENT: readonly string[] = Object.entries(PUSH_RULES).flatMap(
  ([kind, { isOfTheMoment }]) => (isOfTheMoment ? [kind] : []),
);

/** What a device gets right after it is turned on, so the person sees that it works. */
export const FIRST_WORDS: NewsWords = {
  body: 'Notifications are on for this device.',
  path: '/account',
  tag: 'notifications-on',
};

const HOUR_SECONDS = 60 * 60;
/** How long a carrying service keeps a notification for a phone that is off (Decision 9). */
export function keepSecondsOf(kind: NewsKind): number {
  return PUSH_RULES[kind].isOfTheMoment ? HOUR_SECONDS : 24 * HOUR_SECONDS;
}

/** The groups each role can get news of. A guard gets no news about visitors or money. */
export const GROUPS_OF_ROLE: Readonly<Record<HoaRole, readonly PushGroup[]>> = {
  hoa_member: ['visitors', 'payments', 'announcements'],
  hoa_admin: ['visitors', 'announcements'],
  security: ['announcements'],
};

/** The feature of the HOA that a group is about. A group shows only while that is on. */
export const FEATURE_OF_GROUP: Readonly<Record<PushGroup, HoaFeature>> = {
  visitors: 'gate_passes',
  payments: 'dues',
  announcements: 'announcements',
};
