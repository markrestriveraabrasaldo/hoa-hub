import { visitTime } from './pass-times.ts';
import type { Pass, PassType, VisitedPass } from './passes-api.ts';

export const MAX_PEOPLE = 20;

/** How many days after its start a pass can end. The backend counts the hours. */
export function longestDays(multiDay: boolean): number {
  return multiDay ? 7 : 1;
}

export const TYPES = [
  { value: 'guest', label: 'Guest', icon: 'person' },
  { value: 'delivery', label: 'Delivery', icon: 'box' },
  { value: 'service', label: 'Service', icon: 'tool' },
  { value: 'construction', label: 'Construction', icon: 'hat' },
] as const;

type Look = 'good' | 'waiting' | 'problem' | 'closed';

const STATUSES: Record<
  Pass['status'],
  { readonly look: Look; readonly word: string; readonly title: string }
> = {
  active: { look: 'good', word: 'Valid', title: 'Pass ready' },
  waiting_approval: {
    look: 'waiting',
    word: 'Needs approval',
    title: 'Waiting for approval',
  },
  rejected: { look: 'problem', word: 'Rejected', title: 'Pass rejected' },
  not_approved: { look: 'problem', word: 'Not approved', title: 'Not approved' },
  cancelled: { look: 'closed', word: 'Cancelled', title: 'Pass cancelled' },
  ended: { look: 'closed', word: 'Ended', title: 'Pass ended' },
};

export function statusOf({ status }: Pick<Pass, 'status'>) {
  return STATUSES[status];
}

/** The same, and where the visitor of a pass is. */
export function visitedStatusOf(pass: VisitedPass) {
  const status = statusOf(pass);
  const last = pass.visits.at(-1);
  if (pass.status !== 'active' || last === undefined) {
    return status;
  }
  if (last.status === 'in') {
    return { ...status, word: 'Checked in', title: 'Checked in' };
  }
  // On a multi-day pass they can come again tomorrow.
  return pass.multiDay
    ? status
    : { look: 'closed' as const, word: 'Checked out', title: 'Checked out' };
}

/** `In 2:05 PM · Out 5:10 PM`, of the last time they came. Empty when they never did. */
export function lastVisitText(pass: VisitedPass, timeZone: string): string | null {
  const last = pass.visits.at(-1);
  const cameIn = last?.events.find(({ kind }) => kind === 'check_in');
  if (last === undefined || cameIn === undefined) {
    return null;
  }
  const time = (at: string) => visitTime(at, pass.multiDay, timeZone);
  const left = last.events.findLast(({ kind }) => kind === 'check_out');
  const end =
    last.status === 'closed_no_checkout'
      ? 'No check-out recorded'
      : last.status === 'out' && left !== undefined
        ? `Out ${time(left.at)}`
        : null;
  return [`In ${time(cameIn.at)}`, ...(end === null ? [] : [end])].join(' · ');
}

export function typeName({ type }: Pick<Pass, 'type'>): string {
  return TYPES.find(({ value }) => value === type)?.label ?? type;
}

export function peopleText({ people }: Pick<Pass, 'people'>): string {
  return people === 1 ? '1 person' : `${String(people)} people`;
}

const LIST = new Intl.ListFormat('en');

/** `Service and construction passes`. */
function passesOf(types: readonly PassType[]): string {
  const names = LIST.format(types);
  return `${names.charAt(0).toUpperCase()}${names.slice(1)} passes`;
}

/** Which passes wait for an admin, and which do not. */
export function approvalText(
  needsApproval: readonly PassType[],
  whose: 'your admin’s' | 'an admin’s' = 'your admin’s',
): string {
  const others = TYPES.map(({ value }) => value).filter((type) => !needsApproval.includes(type));
  const waiting = `${passesOf(needsApproval)} wait for ${whose} approval.`;
  return others.length === 0 ? waiting : `${waiting} ${passesOf(others)} work right away.`;
}
