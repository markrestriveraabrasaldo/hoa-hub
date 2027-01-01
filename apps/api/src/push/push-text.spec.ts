import { describe, expect, it } from 'vitest';
import type { notifications } from '../notifications/notifications.schema.js';
import { keepSecondsOf, type NewsFacts, type NewsKind, PUSH_RULES } from './push-text.js';

type SavedNews = (typeof notifications.$inferInsert)['news'];

const FACTS: NewsFacts = {
  gateName: 'North Gate',
  passId: 12,
  postTitle: 'No water on Saturday',
  postIsImportant: false,
};
const money = { amount: 150_000, currency: 'PHP' };

/** One of every kind of news in the bell. A new kind does not build until it is here and has a sentence. */
const EVERY_KIND: {
  readonly [Kind in NewsKind]: readonly [SavedNews & { kind: Kind }, string, string];
} = {
  checked_in: [
    { kind: 'checked_in', gateEventId: 1 },
    'Your visitor checked in at North Gate.',
    '/passes/12',
  ],
  checked_out: [
    { kind: 'checked_out', gateEventId: 1 },
    'Your visitor checked out at North Gate.',
    '/passes/12',
  ],
  entry_refused: [
    { kind: 'entry_refused', gateEventId: 1 },
    'Your visitor was refused entry at North Gate.',
    '/passes/12',
  ],
  pass_approved: [{ kind: 'pass_approved', passId: 12 }, 'Your pass was approved.', '/passes/12'],
  pass_rejected: [{ kind: 'pass_rejected', passId: 12 }, 'Your pass was rejected.', '/passes/12'],
  pass_not_approved: [
    { kind: 'pass_not_approved', passId: 12 },
    'Your pass was not approved in time.',
    '/passes/12',
  ],
  scans_paused: [
    { kind: 'scans_paused', gateName: 'North Gate', guardAccountId: 4 },
    'Scanning was paused at North Gate.',
    '/notifications',
  ],
  payment_approved: [
    { kind: 'payment_approved', paymentId: 7, claimed: 160_000, ...money },
    'Your payment was approved.',
    '/bills/payments/7',
  ],
  payment_rejected: [
    { kind: 'payment_rejected', paymentId: 7, ...money },
    'Your payment was rejected.',
    '/bills/payments/7',
  ],
  payment_reversed: [
    { kind: 'payment_reversed', paymentId: 7, ...money },
    'Your payment was reversed.',
    '/bills/payments/7',
  ],
  refund_recorded: [
    { kind: 'refund_recorded', ...money },
    'Your refund was sent.',
    '/bills/payments',
  ],
  refund_reversed: [
    { kind: 'refund_reversed', ...money },
    'Your refund was reversed.',
    '/bills/payments',
  ],
  bills_overdue: [
    { kind: 'bills_overdue', bills: 3, dueOn: '2027-01-15', ...money },
    'You have overdue bills.',
    '/bills',
  ],
  announcement: [
    { kind: 'announcement', announcementId: 5 },
    'No water on Saturday',
    '/announcements/5',
  ],
  pages_changed: [
    { kind: 'pages_changed' },
    'The privacy policy and the terms were changed.',
    '/privacy',
  ],
};

/** Task 1.4 of add-phone-notifications. */
describe('what a notification says', () => {
  it.each(Object.entries(EVERY_KIND))(
    'New kind of news without a sentence: %s has one, and a page to open',
    (_kind, [news, body, path]) => {
      const words = PUSH_RULES[news.kind].words(news, FACTS, 'hoa_member');
      expect(words).toMatchObject({ body, path });
      expect(words.tag).not.toBe('');
      // No amount, in any way of writing one.
      expect(words.body).not.toMatch(/\d|PHP|₱/);
    },
  );

  it('Visitor checked in, Payment approved, Entry refused or payment rejected: no name, plate, reason or amount', () => {
    for (const kind of [
      'checked_in',
      'payment_approved',
      'entry_refused',
      'payment_rejected',
    ] as const) {
      const [news, sentence] = EVERY_KIND[kind];
      // The whole sentence is fixed, so nothing of the person or the payment can be in it.
      expect(PUSH_RULES[kind].words(news, FACTS, 'hoa_member').body).toBe(sentence);
      expect(sentence).toMatch(
        /^Your (visitor (checked in|was refused entry) at North Gate|payment was (approved|rejected))\.$/,
      );
    }
  });

  it('has a rule for every kind of this test, and no other', () => {
    expect(Object.keys(PUSH_RULES).toSorted()).toEqual(Object.keys(EVERY_KIND).toSorted());
  });

  it('opens the page of an admin for an admin', () => {
    const [news] = EVERY_KIND.pass_approved;
    expect(PUSH_RULES.pass_approved.words(news, FACTS, 'hoa_admin').path).toBe('/gate-passes/12');
  });

  it('Announcement title: an Important one says so first', () => {
    const [news] = EVERY_KIND.announcement;
    const words = PUSH_RULES.announcement.words(
      news,
      { ...FACTS, postIsImportant: true },
      'security',
    );
    expect(words.body).toBe('Important: No water on Saturday');
  });

  it('still says something when the gate or the pass is not there any more', () => {
    const [news] = EVERY_KIND.checked_in;
    const words = PUSH_RULES.checked_in.words(
      news,
      { ...FACTS, gateName: null, passId: null },
      'hoa_member',
    );
    expect(words).toMatchObject({ body: 'Your visitor checked in.', path: '/passes' });
  });

  it('is kept for an hour at the gate, and for a day otherwise', () => {
    expect(keepSecondsOf('checked_in')).toBe(3600);
    expect(keepSecondsOf('payment_approved')).toBe(24 * 3600);
    expect(keepSecondsOf('announcement')).toBe(24 * 3600);
  });
});
