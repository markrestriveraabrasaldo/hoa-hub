import type { Payment } from './payments-api.ts';

export const METHODS = [
  { value: 'gcash', label: 'GCash' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'cash', label: 'Cash' },
  { value: 'other', label: 'Other' },
] as const;

export function methodName(method: Payment['method']): string {
  return METHODS.find(({ value }) => value === method)?.label ?? '';
}

/** How each status is stamped, in the words of a member. */
export const STATUS = {
  pending: { kind: 'waiting', word: 'Waiting for review' },
  approved: { kind: 'good', word: 'Approved' },
  rejected: { kind: 'problem', word: 'Rejected' },
  cancelled: { kind: 'closed', word: 'Cancelled' },
} as const;
