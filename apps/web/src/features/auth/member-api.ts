import { z } from 'zod';
import { apiGet, apiPatch, apiPost, readJson } from '../../lib/api-client.ts';
import { listPath, pageOf } from '../../lib/paging.ts';
import { lot, place } from './hoa-api.ts';
import { CHOICES_SHOWN } from '../../components/search-picker.tsx';

const residency = z.enum(['owner', 'tenant']);
export type Residency = z.infer<typeof residency>;

export const RESIDENCY_NAMES: Readonly<Record<Residency, string>> = {
  owner: 'Owner',
  tenant: 'Tenant',
};

export const RESIDENCY_CHOICES = [
  { value: 'owner', label: RESIDENCY_NAMES.owner },
  { value: 'tenant', label: RESIDENCY_NAMES.tenant },
];

const joinPage = z.object({ hoaId: z.number(), hoaName: z.string(), hasLots: z.boolean() });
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
  removedBefore: z.boolean(),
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
const personInSupportList = z.object({
  id: z.number(),
  name: z.string(),
  role: z.enum(['hoa_admin', 'hoa_member', 'estate_admin', 'security']),
  lotName: z.string().nullable(),
  residency: residency.nullable(),
  removedAt: z.coerce.date().nullable(),
  erased: z.boolean(),
  isBack: z.boolean(),
});
export type PersonInSupportList = z.infer<typeof personInSupportList>;
const person = personInSupportList.extend({
  email: z.string().nullable(),
  phone: z.string().nullable(),
});
export type Person = z.infer<typeof person>;
/** `area` is the village or phase of their lot. Empty while the lot still needs one, and without a lot. */
const memberInList = person.extend({ isYou: z.boolean(), area: place.nullable() });
export type MemberInList = z.infer<typeof memberInList>;
/** The lists of people an admin can open. */
export type MemberGroup = 'residents' | 'guards_and_admins' | 'removed';

const ownGates = z.object({ gates: z.array(z.object({ name: z.string() })) });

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
  const query = new URLSearchParams({ pageSize: String(CHOICES_SHOWN), search });
  return apiGet(joinPath(joinCode, `/lots?${query.toString()}`), pageOf(lot), signal);
}

export async function signUp(input: { joinCode: string; form: SignUp }): Promise<void> {
  await apiPost(joinPath(input.joinCode, '/sign-up'), input.form);
}

/** For someone who is signed in. The account they have asks for a place. */
export async function askToJoin(input: {
  joinCode: string;
  home: { readonly lotId: number; readonly residency: string };
}): Promise<void> {
  await apiPost(joinPath(input.joinCode, '/request'), input.home);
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

/** One group of people, or only those whose name or lot holds the search text. */
export function fetchMembers(group: MemberGroup, page: number, signal: AbortSignal, search = '') {
  const query: Record<string, string> = search === '' ? { group } : { group, search };
  return apiGet(listPath('members', page, query), pageOf(memberInList), signal);
}

export function fetchOwnDetails(signal: AbortSignal): Promise<Person> {
  return apiGet('members/own', person, signal);
}

/** The names of the gates where an admin put this guard. */
export async function fetchOwnGates(signal: AbortSignal): Promise<string[]> {
  const { gates } = await apiGet('gate-duty', ownGates, signal);
  return gates.map(({ name }) => name);
}

export async function removeMember(input: { id: number }): Promise<void> {
  await apiPost(`members/${String(input.id)}/remove`);
}

export async function eraseMember(input: { id: number }): Promise<void> {
  await apiPost(`members/${String(input.id)}/erase`);
}

function supportPath(hoaId: string, rest = ''): string {
  return `hoas/${encodeURIComponent(hoaId)}/members${rest}`;
}

/**
 * The backend records every call of this and of the next one in the HOA's audit
 * trail. Neither can be cancelled: a cancelled one is recorded all the same,
 * and would be asked again.
 */
export function fetchSupportList(hoaId: string, page: number) {
  return apiGet(listPath(supportPath(hoaId), page), pageOf(personInSupportList));
}

export function fetchForSupport(hoaId: string, id: number): Promise<Person> {
  return apiGet(supportPath(hoaId, `/${String(id)}`), person);
}

export async function eraseForSupport(input: { hoaId: string; id: number }): Promise<void> {
  await apiPost(supportPath(input.hoaId, `/${String(input.id)}/erase`));
}

export async function changeResidency(input: { member: MemberInList; residency: Residency }) {
  await apiPatch(`members/${String(input.member.id)}`, { residency: input.residency });
}
