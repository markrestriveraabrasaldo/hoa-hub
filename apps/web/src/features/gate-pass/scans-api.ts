import { z } from 'zod';
import { apiPost, readJson } from '../../lib/api-client.ts';
import { tokenFromHash } from '../../lib/link-token.ts';
import { passType, workFields } from './passes-api.ts';

const scan = z.object({
  result: z.enum([
    'valid',
    'not_yet_valid',
    'expired',
    'cancelled',
    'paused',
    'not_a_work_day',
    'outside_work_hours',
    'not_approved',
    'already_used',
    'checked_in_elsewhere',
    'wrong_gate',
    'not_found',
  ]),
  /** The gates to send the visitor to, or the one where they came in. */
  otherGates: z.array(z.string()),
  /** Where and when the visitor came in, when they can be checked out at this gate. */
  inside: z.object({ gate: z.string(), at: z.iso.datetime() }).nullable(),
  /** Empty when no pass has this code. */
  pass: z
    .object({
      visitorName: z.string(),
      type: passType,
      note: z.string().nullable(),
      people: z.number(),
      plateNumber: z.string().nullable(),
      ...workFields,
      startsAt: z.iso.datetime(),
      endsAt: z.iso.datetime(),
      hoaName: z.string(),
      lotName: z.string(),
      timeZone: z.string(),
    })
    .nullable(),
});
export type Scan = z.infer<typeof scan>;

/** The token of a visitor's link, from what a camera read, or `null` for a QR code of something else. */
export function codeInQr(text: string): string | null {
  return URL.canParse(text) ? tokenFromHash(new URL(text).hash) : null;
}

/**
 * Checks a pass at the gate where the guard is on duty. The code is in the body, never in
 * the address. It is empty for a QR code of something else, which counts as a wrong code.
 */
export async function checkCode(code: string | null): Promise<Scan> {
  return scan.parse(await readJson(await apiPost('scans', { code })));
}

export type IdType = 'drivers_license' | 'national_id' | 'passport' | 'company_id' | 'other';

/** `checkedInAt` is empty when the visitor may not come in after all, for the reason in `result`. */
const checkIn = scan.extend({ checkedInAt: z.iso.datetime().nullable() });
/** With the key it was sent with, which finds the way to the lot. */
export type CheckIn = z.infer<typeof checkIn> & { readonly requestKey: string };

/** Lets the visitor in. `requestKey` is the same for every try, so that it happens once. */
export async function sendCheckIn(input: {
  readonly code: string;
  readonly idTypes: readonly IdType[];
  readonly requestKey: string;
}): Promise<CheckIn> {
  const answer = checkIn.parse(await readJson(await apiPost('check-ins', input)));
  return { ...answer, requestKey: input.requestKey };
}

/** `checkedOutAt` is empty when there is nobody to check out here any more. */
const checkOut = scan.extend({ checkedOutAt: z.iso.datetime().nullable() });
export type CheckOut = z.infer<typeof checkOut>;

/** The visitor leaves. `requestKey` is as with a check-in. */
export async function sendCheckOut(input: {
  readonly code: string;
  readonly requestKey: string;
}): Promise<CheckOut> {
  return checkOut.parse(await readJson(await apiPost('check-outs', input)));
}

/** Why a guard sends a visitor away, in the order they are asked. */
export const REFUSAL_REASONS = [
  { value: 'name_mismatch', label: 'Name doesn’t match the ID' },
  { value: 'no_id', label: 'No ID' },
  { value: 'too_many_people', label: 'Too many people' },
  { value: 'refused_id_check', label: 'Refused the ID check' },
  { value: 'other', label: 'Other' },
] as const;

/** `refusedAt` is empty when the pass was no good any more, for the reason in `result`. */
const refusal = scan.extend({ refusedAt: z.iso.datetime().nullable() });
export type Refusal = z.infer<typeof refusal> & {
  readonly reason: (typeof REFUSAL_REASONS)[number]['value'];
};

/** Sends the visitor away. Only `other` has a note. `requestKey` is as with a check-in. */
export async function sendRefusal({
  note,
  ...input
}: {
  readonly code: string;
  readonly reason: Refusal['reason'];
  readonly note: string;
  readonly requestKey: string;
}): Promise<Refusal> {
  const { reason } = input;
  const answer = await apiPost('refusals', reason === 'other' ? { ...input, note } : input);
  return { ...refusal.parse(await readJson(answer)), reason };
}
