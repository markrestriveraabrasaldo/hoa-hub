import type { IconName } from '../../components/tab-icon.tsx';
import { formatDay, formatMonth } from '../../lib/dates.ts';
import { formatAmount } from '../../lib/money.ts';
import type {
  AnnouncementEntry,
  AreaEntry,
  AuditEntry,
  GateEntry,
  MapEntry,
  PassEntry,
  PaymentEntry,
  PersonEntry,
} from './audit-api.ts';
import { ROLE_NAMES } from './invite-rows.tsx';

/** What each action about people is, as a sentence and the part of the app it belongs to. */
const WORDING: Readonly<
  Record<
    PersonEntry['action'],
    {
      readonly area: string;
      readonly say: (who: string, person: string, entry: PersonEntry) => string;
    }
  >
> = {
  account_locked_out: {
    area: 'Sign-in',
    say: (_, person) => `Password sign-in for ${person} was locked for 15 minutes`,
  },
  password_changed: {
    area: 'Sign-in',
    say: (_, person) => `${person} changed their password`,
  },
  password_reset: { area: 'Sign-in', say: (_, person) => `${person} reset their password` },
  sign_in_code_set_up: {
    area: 'Sign-in',
    say: (_, person) => `${person} set up a sign-in code`,
  },
  sign_in_code_locked: {
    area: 'Sign-in',
    say: (_, person) => `Sign-in codes for ${person} were locked for 15 minutes`,
  },
  sign_in_code_turned_off: {
    area: 'Sign-in',
    say: (who, person) => `${who} turned off the sign-in code of ${person}`,
  },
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
  map_editing_taken_over: {
    area: 'Map',
    say: (who, person) => `${who} took over editing the map after ${person} was idle`,
  },
  map_edited_by_support: { area: 'Map', say: (who) => `${who} edited the map` },
  contact_details_changed: {
    area: 'Contact details',
    say: (who) => `${who} changed how residents reach the HOA`,
  },
};

function paymentSentence(who: string, entry: PaymentEntry): string {
  const lot = entry.lotName ?? 'a lot';
  switch (entry.action) {
    case 'dues_amount_changed': {
      const { from, to, currency } = entry.details;
      const before = from === null ? '' : ` from ${formatAmount(from, currency)}`;
      return `${who} ${from === null ? 'set' : 'changed'} the monthly dues${before} to ${formatAmount(to, currency)}`;
    }
    case 'currency_changed':
      return `${who} changed the currency from ${entry.details.from} to ${entry.details.to}`;
    case 'partial_payments_changed':
      return `${who} turned partial payments ${entry.details.to ? 'on' : 'off'}`;
    case 'payment_details_changed':
      return `${who} changed where members pay`;
    case 'lot_amount_set': {
      const { to, currency, startsOn } = entry.details;
      return `${who} set the monthly dues of ${lot} to ${formatAmount(to, currency)} from ${formatMonth(startsOn)}`;
    }
    case 'lot_amount_removed':
      return `${who} removed the custom monthly dues of ${lot}`;
    case 'payment_approved': {
      const { claimed, received, currency } = entry.details;
      const typed = claimed === received ? '' : `, sent in as ${formatAmount(claimed, currency)}`;
      return `${who} approved a payment of ${formatAmount(received, currency)} from ${lot}${typed}`;
    }
    case 'payment_rejected': {
      const { claimed, currency, reason } = entry.details;
      return `${who} rejected a payment of ${formatAmount(claimed, currency)} from ${lot}: ${reason}`;
    }
    case 'support_payments_viewed':
      return `${who} opened the list of payments`;
    case 'support_receipt_viewed':
      return `${who} opened a receipt from ${lot}`;
    case 'payment_recorded':
      return `${who} recorded a payment of ${formatAmount(entry.details.amount, entry.details.currency)} for ${lot}`;
    case 'refund_recorded':
      return `${who} recorded a refund of ${formatAmount(entry.details.amount, entry.details.currency)} to ${lot}`;
    case 'payment_reversed':
    case 'refund_reversed': {
      const { amount, currency, reason } = entry.details;
      const what = entry.action === 'payment_reversed' ? 'a payment' : 'a refund';
      return `${who} reversed ${what} of ${formatAmount(amount, currency)} for ${lot}: ${reason}`;
    }
    case 'charge_added':
    default: {
      const { amount, currency, dueOn } = entry.details;
      const lots = entry.lotName ?? 'all lots';
      return `${who} charged ${lots} ${formatAmount(amount, currency)}, due ${formatDay(dueOn)}`;
    }
  }
}

function mapSentence(who: string, { action, details }: MapEntry): string {
  switch (action) {
    case 'map_published':
      return `${who} published version ${String(details.version)} of the map`;
    case 'map_lots_added': {
      const { count, first, last } = details;
      return count === 1
        ? `${who} added ${first} to the lot list`
        : `${who} added ${String(count)} lots to the lot list, from ${first} to ${last}`;
    }
    case 'map_restored':
    default:
      return `${who} restored version ${String(details.from)} of the map as version ${String(details.version)}`;
  }
}

function areaSentence(who: string, { action, details: { area } }: AreaEntry): string {
  switch (action) {
    case 'phase_created':
      return `${who} added ${area}`;
    case 'area_linked':
      return `${who} linked the HOA to ${area}`;
    case 'area_unlinked':
    default:
      return `${who} unlinked the HOA from ${area}`;
  }
}

const LIST = new Intl.ListFormat('en');

function gateSentence(who: string, person: string, entry: GateEntry): string {
  const { gate } = entry.details;
  switch (entry.action) {
    case 'gate_created':
      return `${who} added the gate ${gate}`;
    case 'gate_renamed':
      return `${who} renamed the gate ${entry.details.from} to ${gate}`;
    case 'gate_kind_changed':
      return `${who} made ${gate} ${entry.details.kind === 'outer' ? 'an outer gate' : 'a shared gate'}`;
    case 'guard_assigned':
      return `${who} put ${person} at ${gate}`;
    case 'guard_unassigned':
      return `${who} took ${person} off ${gate}`;
    case 'gate_coverage_changed':
    default: {
      const { added, removed } = entry.details;
      const changes = [
        ...(added.length === 0 ? [] : [`added ${LIST.format(added)} to`]),
        ...(removed.length === 0 ? [] : [`removed ${LIST.format(removed)} from`]),
      ];
      return `${who} ${changes.join(' and ')} what ${gate} covers`;
    }
  }
}

const PASS_DEEDS = {
  pass_approved: 'approved',
  pass_rejected: 'rejected',
  pass_cancelled: 'cancelled',
  pass_paused: 'paused',
  pass_resumed: 'turned on',
};

const REFUSED_BECAUSE = {
  name_mismatch: 'name doesn’t match the ID',
  no_id: 'no ID',
  too_many_people: 'too many people',
  refused_id_check: 'refused the ID check',
  other: 'another reason',
};

function passSentence(who: string, entry: PassEntry): string {
  if (entry.action === 'logbook_visit_added') {
    const { gate, lot, day } = entry.details;
    return `${who} added a logbook visit to ${lot} at ${gate} on ${formatDay(day)}`;
  }
  if (entry.action === 'support_gate_log_viewed') {
    return `${who} opened the gate log of ${formatDay(entry.details.day)}`;
  }
  if (entry.action === 'pass_refused') {
    const { type, gate, reason } = entry.details;
    return `${who} refused entry on a ${type} pass at ${gate}: ${REFUSED_BECAUSE[reason]}`;
  }
  if (entry.action === 'pass_approval_changed') {
    const { added, removed } = entry.details;
    const changes = [
      ...(added.length === 0 ? [] : [`on for ${LIST.format(added)}`]),
      ...(removed.length === 0 ? [] : [`off for ${LIST.format(removed)}`]),
    ];
    return `${who} turned approval ${changes.join(' and ')} passes`;
  }
  if (entry.action === 'pass_limit_changed') {
    const { from, to } = entry.details;
    return `${who} changed the limit of active passes from ${String(from)} to ${String(to)}`;
  }
  return `${who} ${PASS_DEEDS[entry.action]} a ${entry.details.type} pass`;
}

const ANNOUNCEMENT_WORDS: Record<AnnouncementEntry['action'], string> = {
  announcement_posted: 'posted an announcement',
  announcement_edited: 'edited an announcement',
  announcement_pinned: 'pinned an announcement to the top',
  announcement_unpinned: 'took the pin off an announcement',
  announcement_ended: 'ended an announcement',
  announcement_shown_again: 'showed an ended announcement again',
  announcement_deleted: 'deleted an announcement',
  support_announcements_viewed: 'opened the announcements',
};

/** Without the title: the trail holds none, so that it says nothing about a post that was deleted. */
function announcementSentence(who: string, entry: AnnouncementEntry): string {
  const did = `${who} ${ANNOUNCEMENT_WORDS[entry.action]}`;
  if (entry.action !== 'announcement_posted') {
    return did;
  }
  const { important, places } = entry.details;
  return `${did}${places === undefined ? '' : ` for ${places}`}${important ? ', marked Important' : ''}`;
}

function isAboutAnnouncements(entry: AuditEntry): entry is AnnouncementEntry {
  return (
    entry.action.startsWith('announcement_') || entry.action === 'support_announcements_viewed'
  );
}

function isAboutPasses(entry: AuditEntry): entry is PassEntry {
  return (
    entry.action.startsWith('pass_') ||
    entry.action === 'logbook_visit_added' ||
    entry.action === 'support_gate_log_viewed'
  );
}

function isAboutGates(entry: AuditEntry): entry is GateEntry {
  return entry.action.startsWith('gate_') || entry.action.startsWith('guard_');
}

function isAboutAreas(entry: AuditEntry): entry is AreaEntry {
  return ['phase_created', 'area_linked', 'area_unlinked'].includes(entry.action);
}

function isAboutMap(entry: AuditEntry): entry is MapEntry {
  return ['map_published', 'map_restored', 'map_lots_added'].includes(entry.action);
}

function isAboutPayments(entry: AuditEntry): entry is PaymentEntry {
  return (
    !(entry.action in WORDING) &&
    !isAboutMap(entry) &&
    !isAboutAreas(entry) &&
    !isAboutGates(entry) &&
    !isAboutPasses(entry) &&
    !isAboutAnnouncements(entry)
  );
}

/** Who did it. Most sentences start with these words. */
export function actorOf({ actorName, actorIsSupport }: AuditEntry): string {
  return `${actorName ?? 'Someone'}${actorIsSupport ? ' (HOA Hub support)' : ''}`;
}

/** `Maria Lim approved Ben Santos`. Someone whose details are erased is `a former resident of Lot 12`. */
export function sentenceFor(entry: AuditEntry): string {
  const { personName, personErased, lotName } = entry;
  const who = actorOf(entry);
  if (isAboutMap(entry)) {
    return mapSentence(who, entry);
  }
  if (isAboutAreas(entry)) {
    return areaSentence(who, entry);
  }
  if (isAboutPasses(entry)) {
    return passSentence(who, entry);
  }
  if (isAboutPayments(entry)) {
    return paymentSentence(who, entry);
  }
  if (isAboutAnnouncements(entry)) {
    return announcementSentence(who, entry);
  }
  const former =
    lotName === null
      ? `a ${(personName ?? 'former resident').toLowerCase()}`
      : `a former resident of ${lotName}`;
  const person = personErased ? former : (personName ?? 'someone');
  const sentence = isAboutGates(entry)
    ? gateSentence(who, person, entry)
    : WORDING[entry.action].say(who, person, entry);
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}

/** The part of the app an entry is about. */
export function areaOf(entry: AuditEntry): string {
  if (entry.action.startsWith('support_')) {
    return 'Support view';
  }
  if (isAboutMap(entry)) {
    return 'Map';
  }
  if (isAboutAreas(entry)) {
    return 'Villages and phases';
  }
  if (isAboutGates(entry)) {
    return 'Gates';
  }
  if (isAboutPasses(entry)) {
    return 'Gate passes';
  }
  if (isAboutAnnouncements(entry)) {
    return 'Announcements';
  }
  return isAboutPayments(entry) ? 'Dues' : WORDING[entry.action].area;
}

/** What the sentence leaves out, such as `Security` or `Lot 12`. Empty when that is nothing. */
export function detailOf(entry: AuditEntry): string {
  const { action, role, lotName, personErased } = entry;
  return [
    action === 'announcement_posted' && entry.details.places !== undefined
      ? `Guards ${entry.details.guardsSee === true ? 'see it too' : 'do not see it'}`
      : null,
    action === 'account_locked_out' ? '5 wrong passwords in a row' : null,
    role === null || role === 'hoa_member' ? null : ROLE_NAMES[role],
    // For an erased person and for dues the sentence already says the lot.
    personErased || isAboutPayments(entry) ? null : lotName,
  ]
    .filter((part) => part !== null)
    .join(' · ');
}

const ICONS: Readonly<Record<string, IconName>> = {
  'Sign-in': 'lock',
  Invite: 'mail',
  Map: 'map',
  'Villages and phases': 'house',
  Gates: 'gate',
  'Gate passes': 'pass',
  Dues: 'bill',
  'Contact details': 'phone',
  Announcements: 'megaphone',
};

/** The icon of the part of the app. For the rest, which is about people, it is a person. */
export function iconOf(entry: AuditEntry): IconName {
  return ICONS[areaOf(entry)] ?? 'person';
}

/** Someone was kept out: a refusal at a gate, or a sign-in that was locked. */
export function isKeptOut({ action }: AuditEntry): boolean {
  return action === 'pass_refused' || action === 'account_locked_out';
}
