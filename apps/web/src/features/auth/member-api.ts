import { z } from 'zod';
import { apiGet, apiPatch, apiPost, readJson } from '../../lib/api-client.ts';
import { listPath, lot, pageOf } from './hoa-api.ts';

/** How many lots the sign-up form offers at a time. Typing narrows them down. */
export const LOTS_SHOWN = 6;

const residency = z.enum(['owner', 'tenant']);
export type Residency = z.infer<typeof residency>;

export const RESIDENCY_NAMES: Readonly<Record<Residency, string>> = {
  owner: 'Owner',
  tenant: 'Tenant',
};

const joinPage = z.object({ hoaName: z.string(), hasLots: z.boolean() });
const googleStart = z.object({ url: z.url() });
const joinLink = z.object({ joinLink: z.string() });
const decision = z.object({ emailSent: z.boolean() });
const waitingRequest = z.object({
  id: z.number(),
  name: z.string(),
  email: z.string(),
  lotName: z.string(),
  residency,
  requestedAt: z.coerce.date(),
  lotMemberCount: z.number(),
  reminded: z.boolean(),
});
export type WaitingRequest = z.infer<typeof waitingRequest>;
const ownRequest = z.object({
  request: z
    .object({
      hoaName: z.string(),
      lotName: z.string(),
      residency,
      requestedAt: z.coerce.date(),
      status: z.enum(['pending', 'rejected', 'expired']),
    })
    .nullable(),
});
const member = z.object({
  id: z.number(),
  name: z.string(),
  lotName: z.string(),
  residency,
});
export type Member = z.infer<typeof member>;

/** Where someone lives. Left empty where they have not chosen yet, and the backend says what is missing. */
export interface Home {
  readonly lotId: number | undefined;
  readonly residency: string | undefined;
  readonly phone: string;
}

export interface SignUp extends Home {
  readonly name: string;
  readonly email: string;
  readonly password: string;
}

function joinPath(joinCode: string, rest = ''): string {
  return `join/${encodeURIComponent(joinCode)}${rest}`;
}

export function fetchJoinPage(joinCode: string, signal: AbortSignal) {
  return apiGet(joinPath(joinCode), joinPage, signal);
}

export function searchJoinLots(joinCode: string, search: string, signal: AbortSignal) {
  const query = new URLSearchParams({ pageSize: String(LOTS_SHOWN), search });
  return apiGet(joinPath(joinCode, `/lots?${query.toString()}`), pageOf(lot), signal);
}

export async function signUp(input: { joinCode: string; form: SignUp }): Promise<void> {
  await apiPost(joinPath(input.joinCode, '/sign-up'), input.form);
}

/** Gives the address of Google's page. */
export async function startGoogleSignUp(input: { joinCode: string; home: Home }): Promise<string> {
  const response = await apiPost(joinPath(input.joinCode, '/google'), input.home);
  return googleStart.parse(await readJson(response)).url;
}

export async function fetchOwnRequest(signal: AbortSignal) {
  return (await apiGet('member-requests/own', ownRequest, signal)).request;
}

export function fetchRequests(page: number, signal: AbortSignal) {
  return apiGet(listPath('member-requests', page), pageOf(waitingRequest), signal);
}

export async function decideRequest(input: {
  request: WaitingRequest;
  decision: 'approve' | 'reject';
}): Promise<{ emailSent: boolean }> {
  const path = `member-requests/${String(input.request.id)}/${input.decision}`;
  return decision.parse(await readJson(await apiPost(path)));
}

export async function fetchJoinLink(signal: AbortSignal): Promise<string> {
  return (await apiGet('join-link', joinLink, signal)).joinLink;
}

export async function replaceJoinLink(): Promise<string> {
  return joinLink.parse(await readJson(await apiPost('join-link/replace'))).joinLink;
}

export function fetchMembers(page: number, signal: AbortSignal) {
  return apiGet(listPath('members', page), pageOf(member), signal);
}

export async function changeResidency(input: { member: Member; residency: Residency }) {
  await apiPatch(`members/${String(input.member.id)}`, { residency: input.residency });
}
