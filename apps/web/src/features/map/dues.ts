import type { ShapeId } from './map-style.ts';

/** How a lot is doing with its bills (add-map, "Admin dues view"). In the order of the legend. */
export const DUES_STATUSES = ['paid_up', 'due', 'partly_paid', 'overdue', 'no_bills'] as const;
export type DuesStatus = (typeof DUES_STATUSES)[number];

export type DuesOfLots = ReadonlyMap<ShapeId, DuesStatus>;

export const DUES_WORDS: Readonly<Record<DuesStatus, string>> = {
  paid_up: 'Paid up',
  due: 'Due',
  partly_paid: 'Partly paid',
  overdue: 'Overdue',
  no_bills: 'No bills',
};
