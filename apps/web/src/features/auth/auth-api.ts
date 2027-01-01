import { z } from 'zod';
import { apiGet, apiPost, apiPut, readJson } from '../../lib/api-client.ts';
import { addressOfDevice } from '../../lib/this-device.ts';

const ownPlace = z.object({
  hoaId: z.number(),
  hoaName: z.string(),
  role: z.enum(['hoa_admin', 'hoa_member', 'security']),
  /** A resident's lot. */
  lotName: z.string().nullable(),
  /** One that waits opens once an admin there has approved the person. */
  status: z.enum(['active', 'waiting']),
  /** What is new in its bell. Nothing for the one that is open, whose bell says it. */
  newThings: z.number().nullable(),
});
/** One HOA of the person who is signed in. */
export type OwnPlace = z.infer<typeof ownPlace>;

const meSchema = z.object({
  isProductOwner: z.boolean(),
  membership: z
    .object({
      hoaId: z.number(),
      hoaName: z.string(),
      role: z.enum(['hoa_admin', 'hoa_member', 'security']),
      /** What is on in the HOA. One that this version does not know can be among them. */
      features: z.array(z.string()),
    })
    .nullable(),
  /** For the admins and guards of an estate, who are in no HOA. */
  estate: z
    .object({ estateName: z.string(), role: z.enum(['estate_admin', 'security']) })
    .nullable(),
  /** What an admin has to do before anything else opens: set up a sign-in code, or type one. */
  codeStep: z.enum(['set_up', 'enter']).nullable().default(null),
  /** All HOAs of the person, in the order they joined. `membership` is the open one. */
  places: z.array(ownPlace).default([]),
});
/** Who is signed in, as far as the app needs to know. */
export type Me = z.infer<typeof meSchema>;

const ownAccountSchema = z.object({
  name: z.string(),
  email: z.string(),
  phone: z.string().nullable(),
  signsInWith: z.object({ google: z.boolean(), password: z.boolean() }),
});
/** Someone's own account: their details, and the ways of signing in they have set up. */
export type OwnAccount = z.infer<typeof ownAccountSchema>;

const waitingCountsSchema = z.object({
  requests: z.number(),
  payments: z.number(),
  passes: z.number(),
});
export type WaitingCounts = z.infer<typeof waitingCountsSchema>;

const googleStartSchema = z.object({ url: z.url() });

export function fetchMe(signal: AbortSignal): Promise<Me> {
  return apiGet('auth/me', meSchema, signal);
}

/** Opens another HOA of the person on this device. */
export async function openHoa(hoaId: number): Promise<void> {
  await apiPut('auth/open-hoa', { hoaId });
}

/** How many things wait for an HOA Admin, by the page they are on. */
export function fetchWaitingCounts(signal: AbortSignal): Promise<WaitingCounts> {
  return apiGet('waiting-counts', waitingCountsSchema, signal);
}

export function fetchOwnAccount(signal: AbortSignal): Promise<OwnAccount> {
  return apiGet('auth/account', ownAccountSchema, signal);
}

/** Ends the person's sessions everywhere else. This one goes on. */
export async function changePassword(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  // The other devices stop getting notifications too, so the server has to know which one this is.
  const deviceAddress = await addressOfDevice();
  await apiPost('auth/password/change', {
    ...input,
    ...(deviceAddress === null ? {} : { deviceAddress }),
  });
}

export async function signIn(input: { email: string; password: string }): Promise<void> {
  await apiPost('auth/sign-in', input);
}

/** `deviceAddress` is where this device got notifications. They end with the session, of every HOA. */
export async function signOut(deviceAddress: string | null): Promise<void> {
  await apiPost('auth/sign-out', deviceAddress === null ? {} : { deviceAddress });
}

/** Gives the address of Google's page. */
export async function startGoogleSignIn(): Promise<string> {
  const response = await apiPost('auth/google');
  return googleStartSchema.parse(await readJson(response)).url;
}

export async function verifyEmail(token: string): Promise<void> {
  await apiPost('auth/verify-email', { token });
}

export async function resendVerification(email: string): Promise<void> {
  await apiPost('auth/verify-email/resend', { email });
}

export async function requestPasswordReset(email: string): Promise<void> {
  await apiPost('auth/password-reset/request', { email });
}

/** Fails with `link_not_valid` when the emailed link can no longer set a password. */
export async function checkResetLink(token: string): Promise<void> {
  await apiPost('auth/password-reset/check', { token });
}

export async function resetPassword(input: { token: string; password: string }): Promise<void> {
  await apiPost('auth/password-reset', input);
}
