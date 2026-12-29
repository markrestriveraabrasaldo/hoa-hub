import { z } from 'zod';
import { apiPost, readJson } from '../../lib/api-client.ts';
import { tokenFromHash } from '../../lib/link-token.ts';
import { passType } from './passes-api.ts';

const scan = z.object({
  result: z.enum([
    'valid',
    'not_yet_valid',
    'expired',
    'cancelled',
    'not_approved',
    'already_used',
    'checked_in_elsewhere',
    'wrong_gate',
    'not_found',
  ]),
  /** The gates to send the visitor to, or the one where they came in. */
  otherGates: z.array(z.string()),
  /** Empty when no pass has this code. */
  pass: z
    .object({
      visitorName: z.string(),
      type: passType,
      note: z.string().nullable(),
      people: z.number(),
      plateNumber: z.string().nullable(),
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
