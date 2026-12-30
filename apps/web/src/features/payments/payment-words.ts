import { monthName } from '../../lib/dates.ts';
import type { Bill, Payment } from './payments-api.ts';

export const METHODS = [
  { value: 'gcash', label: 'GCash' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'cash', label: 'Cash' },
  { value: 'other', label: 'Other' },
] as const;

export function methodName(method: Payment['method']): string {
  return METHODS.find(({ value }) => value === method)?.label ?? '';
}

/** `December dues`, or what a one-off charge is for. */
export function billName({ month, description }: Pick<Bill, 'month' | 'description'>): string {
  return month === null ? (description ?? 'Charge') : `${monthName(month)} dues`;
}

const STATUS = {
  pending: { kind: 'waiting', word: 'Waiting for review' },
  approved: { kind: 'good', word: 'Approved' },
  rejected: { kind: 'problem', word: 'Rejected' },
  cancelled: { kind: 'closed', word: 'Cancelled' },
} as const;
const REVERSED = { kind: 'problem', word: 'Reversed' } as const;

/** How a payment is stamped. A reversed one stays approved, but its money no longer counts. */
export function stampOf({ status, reversalReason }: Pick<Payment, 'status' | 'reversalReason'>) {
  return reversalReason === null ? STATUS[status] : REVERSED;
}
