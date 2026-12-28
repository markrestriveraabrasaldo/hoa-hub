import type { Pass, PassType } from './passes-api.ts';

export const MAX_PEOPLE = 20;

export const TYPES = [
  { value: 'guest', label: 'Guest' },
  { value: 'delivery', label: 'Delivery' },
  { value: 'service', label: 'Service' },
  { value: 'construction', label: 'Construction' },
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
