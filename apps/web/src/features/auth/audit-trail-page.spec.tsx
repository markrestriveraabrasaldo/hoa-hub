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

describe('the audit trail page', () => {
  it.each([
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
      '5 wrong passwords in a row · Lot 12 · ',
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
  ])('says what happened: %o', async (changes, sentence, line) => {
    stubBackend({
      'GET auth/me': signedInAsAdmin,
      [TRAIL]: answer({ items: [{ ...BY_MARIA, ...changes }], total: 1 }),
    });

    openApp('/audit-trail');

    const row = within(await screen.findByRole('listitem'));
    expect(row.getByText(sentence)).toBeVisible();
    expect(row.getByText((text) => text.startsWith(`${line}Dec 28, 2026`))).toBeVisible();
    expect(row.queryByRole('button')).not.toBeInTheDocument();
  });

  it('says so when nothing has happened yet', async () => {
    stubBackend({ 'GET auth/me': signedInAsAdmin, [TRAIL]: answer({ items: [], total: 0 }) });

    openApp('/audit-trail');

    expect(await screen.findByText('Nothing has happened yet.')).toBeVisible();
  });
});
