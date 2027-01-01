import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { answer, openApp, signedInAsAdmin, stubBackend } from '../../test/open-app.tsx';

const TRAIL = 'GET audit-trail?page=1&pageSize=50';
const BY_MARIA = {
  id: 1,
  at: '2026-12-28T08:32:00.000Z',
  action: 'member_approved',
  actorName: 'Maria Lim',
  actorIsSupport: false,
  personName: 'Ben Santos',
  personErased: false,
  lotName: 'Lot 12',
  invitedEmail: null,
  role: null,
  residency: null,
};
const NOBODY = { actorName: null, personName: null, lotName: null };
const FORMER = { personName: 'Former resident', personErased: true };
const ROAD_REPAIR = {
  amount: 300_000,
  currency: 'PHP',
  dueOn: '2027-04-30',
};
const ROAD_REPAIR_TEXT = '₱3,000.00, due Apr 30, 2027';

describe('the audit trail page', () => {
  it.each<[object, string, string]>([
    [{}, 'Maria Lim approved Ben Santos', 'Join request · Lot 12 · '],
    [{ action: 'member_rejected' }, 'Maria Lim rejected Ben Santos', 'Join request · Lot 12 · '],
    [
      { action: 'residency_changed', residency: 'tenant' },
      'Maria Lim marked Ben Santos as tenant',
      'Members · Lot 12 · ',
    ],
    [
      { action: 'member_removed', role: 'hoa_member' },
      'Maria Lim removed Ben Santos',
      'Members · Lot 12 · ',
    ],
    [
      { action: 'details_erased', ...FORMER },
      'Maria Lim erased the name, email and phone of a former resident of Lot 12',
      'Members · ',
    ],
    [
      { action: 'details_erased', personName: 'Former guard', personErased: true, lotName: null },
      'Maria Lim erased the name, email and phone of a former guard',
      'Members · ',
    ],
    [
      {
        ...NOBODY,
        action: 'invite_sent',
        actorName: 'Maria Lim',
        invitedEmail: 'rico@hoa-hub.test',
        role: 'security',
      },
      'Maria Lim invited rico@hoa-hub.test',
      'Invite · Security · ',
    ],
    [
      { action: 'invite_accepted', personName: 'Liza Tan', lotName: null, role: 'hoa_admin' },
      'Liza Tan accepted an invite',
      'Invite · HOA Admin · ',
    ],
    [
      { action: 'account_locked_out', actorName: null },
      'Password sign-in for Ben Santos was locked for 15 minutes',
      'Sign-in · 5 wrong passwords in a row · Lot 12 · ',
    ],
    [
      { action: 'password_reset', ...FORMER },
      'A former resident of Lot 12 reset their password',
      'Sign-in · ',
    ],
    [{ action: 'password_reset' }, 'Ben Santos reset their password', 'Sign-in · Lot 12 · '],
    [
      {
        ...NOBODY,
        action: 'support_members_viewed',
        actorName: 'Sam Navarro',
        actorIsSupport: true,
      },
      'Sam Navarro (HOA Hub support) opened the list of members',
      'Support view · ',
    ],
    [
      { action: 'support_member_viewed', actorName: 'Sam Navarro', actorIsSupport: true },
      'Sam Navarro (HOA Hub support) opened the details of Ben Santos',
      'Support view · Lot 12 · ',
    ],
    ...(
      [
        [
          'dues_amount_changed',
          { from: null, to: 150_000, currency: 'PHP' },
          'set the monthly dues to ₱1,500.00',
        ],
        [
          'dues_amount_changed',
          { from: 150_000, to: 180_000, currency: 'PHP' },
          'changed the monthly dues from ₱1,500.00 to ₱1,800.00',
        ],
        ['currency_changed', { from: 'PHP', to: 'USD' }, 'changed the currency from PHP to USD'],
        ['partial_payments_changed', { to: false }, 'turned partial payments off'],
        ['partial_payments_changed', { to: true }, 'turned partial payments on'],
        ['payment_details_changed', {}, 'changed where members pay'],
        [
          'lot_amount_set',
          { to: 200_000, currency: 'PHP', startsOn: '2027-04-01' },
          'set the monthly dues of Lot 12 to ₱2,000.00 from April 2027',
        ],
        ['lot_amount_removed', {}, 'removed the custom monthly dues of Lot 12'],
        ['charge_added', ROAD_REPAIR, `charged Lot 12 ${ROAD_REPAIR_TEXT}`],
        [
          'payment_approved',
          { claimed: 150_000, received: 150_000, currency: 'PHP' },
          'approved a payment of ₱1,500.00 from Lot 12',
        ],
        [
          'payment_approved',
          { claimed: 150_000, received: 100_000, currency: 'PHP' },
          'approved a payment of ₱1,000.00 from Lot 12, sent in as ₱1,500.00',
        ],
        ['support_payments_viewed', { page: 1 }, 'opened the list of payments'],
        ['support_receipt_viewed', { paymentId: 7 }, 'opened a receipt from Lot 12'],
        [
          'payment_recorded',
          { amount: 150_000, currency: 'PHP' },
          'recorded a payment of ₱1,500.00 for Lot 12',
        ],
        [
          'refund_recorded',
          { amount: 50_000, currency: 'PHP' },
          'recorded a refund of ₱500.00 to Lot 12',
        ],
        [
          'payment_reversed',
          { amount: 150_000, currency: 'PHP', reason: 'Transfer returned' },
          'reversed a payment of ₱1,500.00 for Lot 12: Transfer returned',
        ],
        [
          'refund_reversed',
          { amount: 50_000, currency: 'PHP', reason: 'It never arrived' },
          'reversed a refund of ₱500.00 for Lot 12: It never arrived',
        ],
        [
          'payment_rejected',
          { claimed: 150_000, currency: 'PHP', reason: 'No matching transfer' },
          'rejected a payment of ₱1,500.00 from Lot 12: No matching transfer',
        ],
      ] as const
    ).map(([action, details, did]): [object, string, string] => [
      { action, details, personName: null },
      `Maria Lim ${did}`,
      action.startsWith('support_') ? 'Support view · ' : 'Dues · ',
    ]),
    [
      { ...NOBODY, action: 'charge_added', details: ROAD_REPAIR, actorName: 'Maria Lim' },
      `Maria Lim charged all lots ${ROAD_REPAIR_TEXT}`,
      'Dues · ',
    ],
    [
      { action: 'map_published', personName: null, lotName: null, details: { version: 5 } },
      'Maria Lim published version 5 of the map',
      'Map · ',
    ],
    [
      { action: 'map_restored', personName: null, lotName: null, details: { version: 6, from: 4 } },
      'Maria Lim restored version 4 of the map as version 6',
      'Map · ',
    ],
    [
      {
        action: 'map_lots_added',
        personName: null,
        lotName: null,
        details: { count: 24, first: 'Block 1, Lot 1', last: 'Block 1, Lot 24' },
      },
      'Maria Lim added 24 lots to the lot list, from Block 1, Lot 1 to Block 1, Lot 24',
      'Map · ',
    ],
    ...[
      ['phase_created', 'added Maple Grove, Phase 1'],
      ['area_linked', 'linked the HOA to Maple Grove, Phase 1'],
      ['area_unlinked', 'unlinked the HOA from Maple Grove, Phase 1'],
    ].map(([action, what]): [object, string, string] => [
      { ...NOBODY, action, details: { area: 'Maple Grove, Phase 1' }, actorName: 'Maria Lim' },
      `Maria Lim ${what ?? ''}`,
      'Villages and phases · ',
    ]),
    [
      {
        ...NOBODY,
        action: 'pass_approved',
        details: { passId: 7, type: 'construction' },
        actorName: 'Maria Lim',
        lotName: 'Lot 14',
      },
      'Maria Lim approved a construction pass',
      'Gate passes · Lot 14 · ',
    ],
    [
      {
        ...NOBODY,
        action: 'pass_cancelled',
        details: { passId: 7, type: 'guest' },
        actorName: 'Maria Lim',
        lotName: 'Lot 14',
      },
      'Maria Lim cancelled a guest pass',
      'Gate passes · Lot 14 · ',
    ],
    [
      {
        ...NOBODY,
        action: 'pass_paused',
        details: { passId: 7, type: 'staff' },
        actorName: 'Juan Cruz',
        lotName: 'Lot 14',
      },
      'Juan Cruz paused a staff pass',
      'Gate passes · Lot 14 · ',
    ],
    [
      {
        ...NOBODY,
        action: 'pass_resumed',
        details: { passId: 7, type: 'staff' },
        actorName: 'Juan Cruz',
        lotName: 'Lot 14',
      },
      'Juan Cruz turned on a staff pass',
      'Gate passes · Lot 14 · ',
    ],
    [
      {
        ...NOBODY,
        action: 'pass_refused',
        details: { passId: 7, type: 'guest', gate: 'South Gate', reason: 'no_id' },
        actorName: 'Rico Santos',
      },
      'Rico Santos refused entry on a guest pass at South Gate: no ID',
      'Gate passes · ',
    ],
    [
      {
        ...NOBODY,
        action: 'logbook_visit_added',
        details: { entryId: 3, gate: 'South Gate', lot: 'Phase 6, Lot 14', day: '2026-12-10' },
        actorName: 'Maria Lim',
      },
      'Maria Lim added a logbook visit to Phase 6, Lot 14 at South Gate on Dec 10, 2026',
      'Gate passes · ',
    ],
    [
      {
        ...NOBODY,
        action: 'support_gate_log_viewed',
        details: { day: '2026-12-10', page: 1 },
        actorName: 'Sam Navarro',
        actorIsSupport: true,
      },
      'Sam Navarro (HOA Hub support) opened the gate log of Dec 10, 2026',
      'Support view · ',
    ],
    [
      {
        ...NOBODY,
        action: 'pass_limit_changed',
        details: { from: 20, to: 60 },
        actorName: 'Maria Lim',
        lotName: 'Lot 14',
      },
      'Maria Lim changed the limit of active passes from 20 to 60',
      'Gate passes · Lot 14 · ',
    ],
    [
      {
        ...NOBODY,
        action: 'pass_approval_changed',
        details: { added: ['guest', 'service'], removed: ['delivery'] },
        actorName: 'Maria Lim',
      },
      'Maria Lim turned approval on for guest and service and off for delivery passes',
      'Gate passes · ',
    ],
    [
      {
        ...NOBODY,
        action: 'gate_created',
        details: { gate: 'North Gate' },
        actorName: 'Maria Lim',
      },
      'Maria Lim added the gate North Gate',
      'Gates · ',
    ],
    [
      {
        ...NOBODY,
        action: 'gate_renamed',
        details: { gate: 'North Gate', from: 'Old Gate' },
        actorName: 'Maria Lim',
      },
      'Maria Lim renamed the gate Old Gate to North Gate',
      'Gates · ',
    ],
    [
      {
        ...NOBODY,
        action: 'gate_coverage_changed',
        details: { gate: 'North Gate', added: ['Phase 1', 'Phase 2'], removed: ['Phase 3'] },
        actorName: 'Maria Lim',
      },
      'Maria Lim added Phase 1 and Phase 2 to and removed Phase 3 from what North Gate covers',
      'Gates · ',
    ],
    // add-announcements: never the title, so nothing is told about a post that was deleted.
    ...[
      ['announcement_posted', { important: true }, 'posted an announcement, marked Important'],
      ['announcement_posted', { important: false }, 'posted an announcement'],
      ['announcement_edited', {}, 'edited an announcement'],
      ['announcement_pinned', {}, 'pinned an announcement to the top'],
      ['announcement_unpinned', {}, 'took the pin off an announcement'],
      ['announcement_ended', {}, 'ended an announcement'],
      ['announcement_shown_again', {}, 'showed an ended announcement again'],
      ['announcement_deleted', {}, 'deleted an announcement'],
    ].map(([action, details, what]): [object, string, string] => [
      { ...NOBODY, action, details, actorName: 'Maria Lim' },
      `Maria Lim ${typeof what === 'string' ? what : ''}`,
      'Announcements · ',
    ]),
    // add-posts-for-phases-and-blocks, "Audit trail": what the places were called that day.
    ...[
      [true, 'Guards see it too'],
      [false, 'Guards do not see it'],
    ].map(([guardsSee, detail]): [object, string, string] => [
      {
        ...NOBODY,
        action: 'announcement_posted',
        details: { important: true, places: 'Phase 1, Block 5; Phase 2', guardsSee },
        actorName: 'Maria Lim',
      },
      'Maria Lim posted an announcement for Phase 1, Block 5; Phase 2, marked Important',
      `Announcements · ${String(detail)} · `,
    ]),
    [
      {
        ...NOBODY,
        action: 'support_announcements_viewed',
        details: {},
        actorName: 'Sam Navarro',
        actorIsSupport: true,
      },
      'Sam Navarro (HOA Hub support) opened the announcements',
      'Support view · ',
    ],
    ...[
      ['guard_assigned', 'put Rico Santos at North Gate'],
      ['guard_unassigned', 'took Rico Santos off North Gate'],
    ].map(([action, what]): [object, string, string] => [
      { action, personName: 'Rico Santos', lotName: null, details: { gate: 'North Gate' } },
      `Maria Lim ${what ?? ''}`,
      'Gates · ',
    ]),
  ])('says what happened: %o', async (changes, sentence, line) => {
    stubBackend({
      'GET auth/me': signedInAsAdmin,
      [TRAIL]: answer({ items: [{ ...BY_MARIA, ...changes }], total: 1 }),
    });

    openApp('/audit-trail');

    const row = await screen.findByRole('listitem');
    expect(row).toHaveTextContent(sentence);
    const [part = '', ...details] = line.split(' · ').filter((text) => text !== '');
    expect(within(row).getByText(part)).toBeVisible();
    // Below the sentence, and nothing when the sentence has it all.
    expect(row.textContent.endsWith(`${sentence}${details.join(' · ')}`)).toBe(true);
    expect(within(row).queryByRole('button')).not.toBeInTheDocument();
  });

  it('has a leaf for each day, with the newest first', async () => {
    const now = new Date();
    const daysAgo = (days: number, minute: number) =>
      new Date(now.getFullYear(), now.getMonth(), now.getDate() - days, 0, minute).toISOString();
    stubBackend({
      'GET auth/me': signedInAsAdmin,
      [TRAIL]: answer({
        items: [
          { ...BY_MARIA, id: 4, at: daysAgo(0, 1) },
          { ...BY_MARIA, id: 3, at: daysAgo(1, 2) },
          { ...BY_MARIA, id: 2, at: daysAgo(1, 1) },
          { ...BY_MARIA, id: 1, at: '2020-03-05T08:32:00.000Z' },
        ],
        total: 4,
      }),
    });

    openApp('/audit-trail');

    const lists = await screen.findAllByRole('list', { name: /^Audit trail, / });
    expect(lists.map((list) => within(list).getAllByRole('listitem').length)).toEqual([1, 2, 1]);
    const days = screen.getAllByRole('heading', { level: 2 }).map((day) => day.textContent);
    expect(days[0]).toMatch(/ Today$/);
    expect(days[1]).toMatch(/ Yesterday$/);
    expect(days[2]).toBe('Mar 5 2020');
  });

  it('marks a refusal and a locked sign-in, and nothing else', async () => {
    stubBackend({
      'GET auth/me': signedInAsAdmin,
      [TRAIL]: answer({
        items: [
          { ...BY_MARIA, id: 3 },
          { ...BY_MARIA, id: 2, action: 'account_locked_out', actorName: null },
          {
            ...BY_MARIA,
            ...NOBODY,
            id: 1,
            action: 'pass_refused',
            actorName: 'Rico Santos',
            details: { passId: 7, type: 'guest', gate: 'South Gate', reason: 'no_id' },
          },
        ],
        total: 3,
      }),
    });

    openApp('/audit-trail');

    const entries = await screen.findAllByRole('listitem');
    expect(entries.map(({ className }) => className.includes('alert'))).toEqual([
      false,
      true,
      true,
    ]);
  });

  it('says so when nothing has happened yet', async () => {
    stubBackend({ 'GET auth/me': signedInAsAdmin, [TRAIL]: answer({ items: [], total: 0 }) });

    openApp('/audit-trail');

    expect(await screen.findByText('Nothing has happened yet.')).toBeVisible();
  });
});
