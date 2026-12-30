import type { Page } from '@playwright/test';

/** Presses the gate where the guard stands. */
export async function goOnDuty(guard: Page, gate: string): Promise<void> {
  await guard.getByRole('button', { name: new RegExp(`^${gate}`) }).click();
}

export async function checkCode(guard: Page, code: string): Promise<void> {
  await guard.getByLabel('Backup code').fill(code);
  await guard.getByRole('button', { name: 'Check code' }).click();
}

/** The ID that one person of the visit showed. */
export async function pickId(guard: Page, person: number, type: string): Promise<void> {
  await guard.getByRole('button', { name: new RegExp(`^Person ${String(person)}`) }).click();
  await guard.getByRole('dialog').getByRole('button', { name: type }).click();
}
