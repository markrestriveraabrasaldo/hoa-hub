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

/** Checks a pass at the gate where the guard is on duty. The code is in the body, never in the address. */
export async function checkCode(code: string): Promise<Scan> {
  return scan.parse(await readJson(await apiPost('scans', { code })));
}

/** The same for what a camera read. A QR code that is no visitor's link is of no pass, and is sent nowhere. */
export function checkQrCode(text: string): Promise<Scan> {
  const token = URL.canParse(text) ? tokenFromHash(new URL(text).hash) : null;
  return token === null
    ? Promise.resolve({ result: 'not_found', otherGates: [], pass: null })
    : checkCode(token);
}
