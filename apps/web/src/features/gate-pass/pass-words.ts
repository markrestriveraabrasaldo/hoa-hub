import type { Pass } from './passes-api.ts';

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
