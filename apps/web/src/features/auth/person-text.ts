import { ROLE_NAMES } from './invite-rows.tsx';
import { type MemberInList, type PersonInSupportList, RESIDENCY_NAMES } from './member-api.ts';

const DAY = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' });
const DAY_AND_YEAR = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });

/** `Pedro Cruz`, or `Former resident of Lot 12` once the details are erased. */
export function nameOf({ name, lotName, erased }: PersonInSupportList): string {
  return erased && lotName !== null ? `${name} of ${lotName}` : name;
}

/** Where a resident lives, or what someone does: `Lot 14 · Owner`, or `Security`. */
export function placeOf({ role, lotName, residency }: PersonInSupportList): string {
  if (role !== 'hoa_member') {
    return ROLE_NAMES[role];
  }
  return [lotName, residency === null ? null : RESIDENCY_NAMES[residency]]
    .filter((part) => part !== null)
    .join(' · ');
}

/** `removed Dec 28`, with the year once that is not this one. */
export function removedOn(removedAt: Date, today: Date): string {
  const format = removedAt.getFullYear() === today.getFullYear() ? DAY : DAY_AND_YEAR;
  return `removed ${format.format(removedAt)}`;
}

/** That it is the person who looks, and since when someone is gone. */
export function statusOf(person: MemberInList, today: Date): string[] {
  return [
    ...(person.isYou ? ['you'] : []),
    ...(person.removedAt === null ? [] : [removedOn(person.removedAt, today)]),
    ...(person.removedAt !== null && person.isBack ? ['came back or asked to'] : []),
  ];
}

/** `Lot 14 · Owner · removed Dec 28`. */
export function personLine(person: MemberInList, today: Date): string {
  return [placeOf(person), ...statusOf(person, today)].join(' · ');
}

export function adminsOf(count: number): string {
  if (count === 0) {
    return 'No HOA Admin yet';
  }
  return count === 1 ? '1 HOA Admin' : `${String(count)} HOA Admins`;
}
