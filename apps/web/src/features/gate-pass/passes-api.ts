import { z } from 'zod';
import { apiGet, apiPatch, apiPost, apiPut, readJson } from '../../lib/api-client.ts';
import { listPath, pageOf } from '../../lib/paging.ts';

export const passType = z.enum(['guest', 'delivery', 'service', 'construction', 'staff']);
export type PassType = z.infer<typeof passType>;

/** What a member's form needs: the lot it is for, and the time zone of its times. */
const passForm = z.object({
  lot: z.object({ id: z.number(), name: z.string() }),
  timeZone: z.string(),
  /** The types that wait for an admin. */
  needsApproval: z.array(passType),
});
export type PassForm = z.infer<typeof passForm>;

/** When household staff come. Every other pass has none of it. */
export const workFields = {
  /** Only of household staff: the days of the week, from Sunday as 0, and from when to when. */
  workDays: z.array(z.number()).nullable().default(null),
  workFrom: z.string().nullable().default(null),
  workTo: z.string().nullable().default(null),
};

const pass = z.object({
  id: z.number(),
  visitorName: z.string(),
  type: passType,
  note: z.string().nullable(),
  people: z.number(),
  plateNumber: z.string().nullable(),
  /** One entry a day, instead of one entry. */
  multiDay: z.boolean(),
  ...workFields,
  /** Since when it is paused. Only for household staff. */
  pausedAt: z.iso.datetime().nullable().default(null),
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
  status: z.enum(['waiting_approval', 'active', 'rejected', 'not_approved', 'cancelled', 'ended']),
});
export type Pass = z.infer<typeof pass>;

/** One time the visitor came in. The events are in the order they happened. */
const visit = z.object({
  status: z.enum(['in', 'out', 'closed_no_checkout']),
  events: z.array(
    z.object({
      kind: z.enum(['check_in', 'check_out']),
      gate: z.string(),
      at: z.iso.datetime(),
    }),
  ),
});
export type Visit = z.infer<typeof visit>;
/** Oldest first. A multi-day pass can have one a day. */
const visitedPass = pass.extend({ visits: z.array(visit) });
export type VisitedPass = z.infer<typeof visitedPass>;

const passDetails = visitedPass.extend({
  lotId: z.number(),
  hoaName: z.string(),
  lotName: z.string(),
  timeZone: z.string(),
  createdAt: z.iso.datetime(),
  /** Why an admin said no. */
  rejectionReason: z.string().nullable(),
  /** Who made it, only for an admin. Its name is empty when the person's details were erased. */
  createdBy: z.object({ name: z.string().nullable() }).nullable(),
  /** An admin approved it for the times it has. */
  isApproved: z.boolean(),
  /** What the person looking can change. `all` is also cancelling, and `people` only a higher number. */
  changes: z.enum(['all', 'people', 'pause_or_stop', 'stop', 'none']),
  /** Both only for the person who made the pass, while it can still be used. */
  backupCode: z.string().nullable(),
  linkToken: z.string().nullable(),
});
export type PassDetails = z.infer<typeof passDetails>;

/** What a visitor sees of their pass: nothing about the people who live there. */
const visitorPass = pass
  .pick({
    visitorName: true,
    type: true,
    people: true,
    workDays: true,
    workFrom: true,
    workTo: true,
    pausedAt: true,
    startsAt: true,
    endsAt: true,
    status: true,
  })
  .extend({
    hoaName: z.string(),
    lotName: z.string(),
    timeZone: z.string(),
    /** The gates that let them in, by name. */
    gates: z.array(z.string()),
    /** Empty until an admin has approved the pass. */
    backupCode: z.string().nullable(),
  });
export type VisitorPass = z.infer<typeof visitorPass>;

const passList = passForm.extend(pageOf(visitedPass).shape).extend({
  /** How many the member made themselves, and how many they can have at once. */
  activeCount: z.number(),
  activeLimit: z.number(),
});
const lotPass = visitedPass.extend({
  /** Empty when the person's details were erased. */
  createdBy: z.string().nullable(),
});
export type LotPass = z.infer<typeof lotPass>;
const lotPassList = passForm.extend(pageOf(lotPass).shape).extend({ activeLimit: z.number() });
const lotChoices = pageOf(z.object({ id: z.number(), name: z.string() }));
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

/** The token is in the body, never in the address. */
export async function openVisitorPass(token: string): Promise<VisitorPass> {
  return visitorPass.parse(await readJson(await apiPost('visitor-pass', { token })));
}

export async function createPass(lotId: number, input: NewPass) {
  return newPass.parse(await readJson(await apiPost(`lots/${String(lotId)}/passes`, input)));
}

export interface NewStaffPass {
  readonly visitorName: string;
  readonly workDays: readonly number[];
  /** Such as `07:00`. */
  readonly workFrom: string;
  readonly workTo: string;
  readonly months: number;
}

export async function createStaffPass(lotId: number, input: NewStaffPass) {
  return newPass.parse(await readJson(await apiPost(`lots/${String(lotId)}/staff-passes`, input)));
}

export async function pausePass(id: number, isPaused: boolean): Promise<void> {
  await apiPost(`passes/${String(id)}/${isPaused ? 'pause' : 'resume'}`);
}

/** What to change about a pass. What is left out stays as it is. */
export interface PassChange {
  readonly startsAt?: string;
  readonly endsAt?: string;
  readonly people?: number;
  readonly note?: string;
}

export async function changePass(id: number, change: PassChange): Promise<void> {
  await apiPatch(`passes/${String(id)}`, change);
}

export async function cancelPass(id: number): Promise<void> {
  await apiPost(`passes/${String(id)}/cancel`);
}

/** The lots of an admin's HOA, to pick one. */
export function fetchLotChoices(search: string, signal: AbortSignal) {
  const query = new URLSearchParams({ pageSize: '10', search });
  return apiGet(`lots?${query.toString()}`, lotChoices, signal);
}

export function fetchLotPassForm(lotId: string, signal: AbortSignal) {
  return apiGet(`lots/${encodeURIComponent(lotId)}/pass-form`, passForm, signal);
}

export function fetchLotPasses(lotId: string, group: PassGroup, page: number, signal: AbortSignal) {
  return apiGet(
    listPath(`lots/${encodeURIComponent(lotId)}/passes`, page, { group }),
    lotPassList,
    signal,
  );
}

export async function changePassLimit(lotId: number, activePasses: number): Promise<void> {
  await apiPut(`lots/${String(lotId)}/pass-limit`, { activePasses });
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
