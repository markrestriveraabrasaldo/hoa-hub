import { queryOptions } from '@tanstack/react-query';
import { z } from 'zod';
import { apiGet, apiPut } from '../../lib/api-client.ts';

const hours = z.object({ open: z.string(), close: z.string() }).nullable();
/** From when to when, such as `08:00` to `17:00`. Nothing on a day that the office is closed. */
export type Hours = z.infer<typeof hours>;

const contact = z.object({
  phone: z.string().nullable(),
  email: z.string().nullable(),
  place: z.string().nullable(),
  weekdays: hours,
  saturday: hours,
  sunday: hours,
});
/** How residents reach their HOA. Whatever the HOA has not said is empty. */
export type HoaContact = z.infer<typeof contact>;

/** Of the person's own HOA, or of the one they asked to join. */
export const hoaContactQuery = queryOptions({
  queryKey: ['hoa-contact'],
  queryFn: async ({ signal }) =>
    (await apiGet('hoa-contact', z.object({ contact: contact.nullable() }), signal)).contact,
});

export async function changeHoaContact(change: HoaContact): Promise<void> {
  await apiPut('hoa-contact', change);
}

export const OFFICE_DAYS = [
  { key: 'weekdays', name: 'Mon to Fri' },
  { key: 'saturday', name: 'Saturday' },
  { key: 'sunday', name: 'Sunday' },
] as const;

/** Nobody can do anything with an empty card. */
export function saysSomething(said: HoaContact | null | undefined): said is HoaContact {
  return said !== null && said !== undefined && Object.values(said).some((part) => part !== null);
}
