import { z } from 'zod';
import { apiGet, apiPost, apiPut, readJson } from '../../lib/api-client.ts';
import { listPath, pageOf } from '../../lib/paging.ts';

const passType = z.enum(['guest', 'delivery', 'service', 'construction']);
export type PassType = z.infer<typeof passType>;

/** What a member's form needs: the lot it is for, and the time zone of its times. */
const passForm = z.object({
  lot: z.object({ id: z.number(), name: z.string() }),
  timeZone: z.string(),
  /** The types that wait for an admin. */
  needsApproval: z.array(passType),
});
export type PassForm = z.infer<typeof passForm>;

const pass = z.object({
  id: z.number(),
  visitorName: z.string(),
  type: passType,
  note: z.string().nullable(),
  people: z.number(),
  plateNumber: z.string().nullable(),
  /** One entry a day, instead of one entry. */
  multiDay: z.boolean(),
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
  status: z.enum(['waiting_approval', 'active', 'rejected', 'not_approved', 'cancelled', 'ended']),
});
export type Pass = z.infer<typeof pass>;

const passDetails = pass.extend({
  hoaName: z.string(),
  lotName: z.string(),
  timeZone: z.string(),
  createdAt: z.iso.datetime(),
  /** Why an admin said no. */
  rejectionReason: z.string().nullable(),
  /** Only for the person who made the pass, while it can still be used. */
  backupCode: z.string().nullable(),
});
export type PassDetails = z.infer<typeof passDetails>;

const passList = passForm.extend(pageOf(pass).shape);
const newPass = z.object({ id: z.number() });

/** `active` for passes that can still be used, `history` for the rest. */
export type PassGroup = 'active' | 'history';

export interface NewPass {
  readonly visitorName: string;
  readonly type: string;
  readonly note: string;
  readonly people: number;
  readonly plateNumber: string;
  readonly multiDay: boolean;
  /** What a clock shows where the HOA is, such as `2026-12-29T14:00`. */
  readonly startsAt: string;
  readonly endsAt: string;
}

export function fetchPassForm(signal: AbortSignal) {
  return apiGet('pass-form', passForm, signal);
}

export function fetchPasses(group: PassGroup, page: number, signal: AbortSignal) {
  return apiGet(listPath('passes', page, { group }), passList, signal);
}

export function fetchPass(id: string, signal: AbortSignal) {
  return apiGet(`passes/${encodeURIComponent(id)}`, passDetails, signal);
}

export async function createPass(lotId: number, input: NewPass) {
  return newPass.parse(await readJson(await apiPost(`lots/${String(lotId)}/passes`, input)));
}

const waitingPass = pass.extend({
  lot: z.object({ id: z.number(), name: z.string() }),
  /** Empty when the person's details were erased. */
  createdBy: z.string().nullable(),
});
export type WaitingPass = z.infer<typeof waitingPass>;

const waitingPasses = pageOf(waitingPass).extend({ timeZone: z.string() });
const passSettings = z.object({ needsApproval: z.array(passType) });
export type PassSettings = z.infer<typeof passSettings>;

export function fetchWaitingPasses(page: number, signal: AbortSignal) {
  return apiGet(listPath('pass-approvals', page), waitingPasses, signal);
}

export async function approvePass(id: number): Promise<void> {
  await apiPost(`passes/${String(id)}/approve`);
}

export async function rejectPass({ id, reason }: { id: number; reason: string }): Promise<void> {
  await apiPost(`passes/${String(id)}/reject`, { reason });
}

export function fetchPassSettings(signal: AbortSignal) {
  return apiGet('pass-settings', passSettings, signal);
}

export async function changePassSettings(needsApproval: readonly string[]): Promise<void> {
  await apiPut('pass-settings', { needsApproval });
}
