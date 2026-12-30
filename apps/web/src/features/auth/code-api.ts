import { queryOptions } from '@tanstack/react-query';
import { z } from 'zod';
import { apiGet, apiPost, readJson } from '../../lib/api-client.ts';

const statusSchema = z.object({ isOn: z.boolean(), backupCodesLeft: z.number() });
const setupSchema = z.object({ key: z.string(), link: z.string() });
/** What to add to an authenticator app: the key to type, and the link that its QR code holds. */
export type CodeSetup = z.infer<typeof setupSchema>;
const backupSchema = z.object({ backupCodes: z.array(z.string()) });

/** Whether the person's own sign-in code is set up. Only for admins and Product Owners. */
export const codeStatusQuery = queryOptions({
  queryKey: ['sign-in-code'],
  queryFn: ({ signal }) => apiGet('auth/sign-in-code', statusSchema, signal),
});

/** `code` is needed when one is set up already. */
export async function startCodeSetup(code?: string): Promise<CodeSetup> {
  const body = code === undefined ? {} : { code };
  return setupSchema.parse(await readJson(await apiPost('auth/sign-in-code/start', body)));
}

/** Gives the backup codes, which are shown this once. */
export async function finishCodeSetup(code: string): Promise<readonly string[]> {
  const response = await apiPost('auth/sign-in-code/finish', { code });
  return backupSchema.parse(await readJson(response)).backupCodes;
}

export async function enterCode(input: { code: string; remember: boolean }): Promise<void> {
  await apiPost('auth/sign-in-code/enter', input);
}

export async function renewBackupCodes(code: string): Promise<readonly string[]> {
  const response = await apiPost('auth/sign-in-code/backup-codes', { code });
  return backupSchema.parse(await readJson(response)).backupCodes;
}

/** For a Product Owner, about an admin who lost their phone. */
export async function turnOffCode(email: string): Promise<void> {
  await apiPost('auth/sign-in-code/turn-off', { email });
}
