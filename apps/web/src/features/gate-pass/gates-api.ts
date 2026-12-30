import { z } from 'zod';
import { apiGet, apiPost, apiPut } from '../../lib/api-client.ts';
import { listPath, pageOf } from '../../lib/paging.ts';

const named = z.object({ id: z.number(), name: z.string() });

const coveredArea = named.extend({ shortName: z.string(), villageName: z.string().nullable() });

const gateKind = z.enum(['outer', 'village']);
export type GateKind = z.infer<typeof gateKind>;

const gate = named.extend({ kind: gateKind, areas: z.array(coveredArea) });
export type Gate = z.infer<typeof gate>;

const onDuty = named.extend({
  since: z.iso.datetime(),
  /** When their phone last asked the app for something, to the minute. */
  lastUsedAt: z.iso.datetime(),
});
export type OnDuty = z.infer<typeof onDuty>;

const adminGate = gate.extend({
  guards: z.array(named),
  /** Who picked this gate on their phone and is still signed in there. */
  onDuty: z.array(onDuty),
});
export type AdminGate = z.infer<typeof adminGate>;

const duty = z.object({ gateId: z.number().nullable(), gates: z.array(gate) });

export interface GateInput {
  /** Only for an estate, which has both kinds. */
  readonly kind?: string;
  readonly name: string;
  readonly areaIds: readonly number[];
  /** Guards go by their membership's id. */
  readonly guardIds: readonly number[];
}

export function fetchGates(page: number, signal: AbortSignal) {
  return apiGet(
    listPath('gates', page),
    pageOf(adminGate).extend({ timeZone: z.string() }),
    signal,
  );
}

/** Every gate by name, to pick one. */
export async function fetchGateNames(signal: AbortSignal) {
  return (await apiGet('gates?pageSize=100', pageOf(named), signal)).items;
}

/** What a gate can cover, and who can work at it. */
export async function fetchGateChoices(signal: AbortSignal) {
  const [areas, guards] = await Promise.all([
    apiGet('gates/areas?pageSize=100', pageOf(named), signal),
    apiGet('gates/guards?pageSize=100', pageOf(named), signal),
  ]);
  return { areas: areas.items, guards: guards.items };
}

/** Saves a gate. Without an id it is a new one. */
export async function saveGate({ id, ...input }: GateInput & { id: number | null }): Promise<void> {
  await (id === null ? apiPost('gates', input) : apiPut(`gates/${String(id)}`, input));
}

export const DUTY_KEY = ['gate-duty'];

export function fetchDuty(signal: AbortSignal) {
  return apiGet('gate-duty', duty, signal);
}

export async function goOnDuty(gateId: number | undefined): Promise<void> {
  await apiPut('gate-duty', { gateId });
}

const LIST = new Intl.ListFormat('en');

/** The areas a gate covers. Names their village too when there is more than one. */
export function coveredBy({ areas }: Gate): string[] {
  const isOneVillage = new Set(areas.map(({ villageName }) => villageName)).size === 1;
  return areas.map(({ name, shortName }) => (isOneVillage ? shortName : name));
}

/** `Covers Phase 4 and Phase 5`. */
export function coverageOf(covering: Gate): string {
  return covering.areas.length === 0
    ? 'Covers nothing yet'
    : `Covers ${LIST.format(coveredBy(covering))}`;
}
