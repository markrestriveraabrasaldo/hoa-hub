import { z } from 'zod';
import { apiGet, apiPost, readJson } from '../../lib/api-client.ts';

const meSchema = z.object({
  isProductOwner: z.boolean(),
  membership: z
    .object({
      hoaId: z.number(),
      hoaName: z.string(),
      role: z.enum(['hoa_admin', 'hoa_member', 'security']),
    })
    .nullable(),
  /** For the admins and guards of an estate, who are in no HOA. */
  estate: z
    .object({ estateName: z.string(), role: z.enum(['estate_admin', 'security']) })
    .nullable(),
});
/** Who is signed in, as far as the app needs to know. */
export type Me = z.infer<typeof meSchema>;

const googleStartSchema = z.object({ url: z.url() });

export function fetchMe(signal: AbortSignal): Promise<Me> {
  return apiGet('auth/me', meSchema, signal);
}

export async function signIn(input: { email: string; password: string }): Promise<void> {
  await apiPost('auth/sign-in', input);
}

export async function signOut(): Promise<void> {
  await apiPost('auth/sign-out');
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
