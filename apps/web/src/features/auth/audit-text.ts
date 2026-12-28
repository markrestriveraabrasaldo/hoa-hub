import type { AuditEntry } from './audit-api.ts';
import { ROLE_NAMES } from './invite-rows.tsx';

const WHEN = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' });

/** What each action is about, as a sentence and the part of the app it belongs to. */
const WORDING: Readonly<
  Record<
    AuditEntry['action'],
    {
      readonly area: string;
      readonly say: (who: string, person: string, entry: AuditEntry) => string;
    }
  >
> = {
  account_locked_out: {
    area: '5 wrong passwords in a row',
    say: (_, person) => `Password sign-in for ${person} was locked for 15 minutes`,
  },
  password_reset: { area: 'Sign-in', say: (_, person) => `${person} reset their password` },
  invite_sent: {
    area: 'Invite',
    say: (who, _, { invitedEmail }) => `${who} invited ${invitedEmail ?? 'someone'}`,
  },
  invite_accepted: { area: 'Invite', say: (_, person) => `${person} accepted an invite` },
  member_approved: { area: 'Join request', say: (who, person) => `${who} approved ${person}` },
  member_rejected: { area: 'Join request', say: (who, person) => `${who} rejected ${person}` },
  residency_changed: {
    area: 'Members',
    say: (who, person, { residency }) => `${who} marked ${person} as ${residency ?? 'changed'}`,
  },
  member_removed: { area: 'Members', say: (who, person) => `${who} removed ${person}` },
  details_erased: {
    area: 'Members',
    say: (who, person) => `${who} erased the name, email and phone of ${person}`,
  },
  support_members_viewed: {
    area: 'Support view',
    say: (who) => `${who} opened the list of members`,
  },
  support_member_viewed: {
    area: 'Support view',
    say: (who, person) => `${who} opened the details of ${person}`,
  },
};

/** `Maria Lim approved Ben Santos`. Someone whose details are erased is `a former resident of Lot 12`. */
export function sentenceFor(entry: AuditEntry): string {
  const { actorName, actorIsSupport, personName, personErased, lotName } = entry;
  const who = `${actorName ?? 'Someone'}${actorIsSupport ? ' (HOA Hub support)' : ''}`;
  const former = lotName === null ? 'a former resident' : `a former resident of ${lotName}`;
  const sentence = WORDING[entry.action].say(
    who,
    personErased ? former : (personName ?? 'someone'),
    entry,
  );
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}

/** `Join request · Lot 12 · Dec 28, 2026, 4:32 PM`. */
export function lineFor(entry: AuditEntry): string {
  const { role, lotName, personErased, at } = entry;
  return [
    WORDING[entry.action].area,
    role === null || role === 'hoa_member' ? null : ROLE_NAMES[role],
    // For an erased person the sentence already says the lot.
    personErased ? null : lotName,
    WHEN.format(at),
  ]
    .filter((part) => part !== null)
    .join(' · ');
}
