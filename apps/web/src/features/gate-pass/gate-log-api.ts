import { z } from 'zod';
import { apiGet } from '../../lib/api-client.ts';
import { listPath, pageOf } from '../../lib/paging.ts';
import { passType } from './passes-api.ts';
import { REFUSAL_REASONS } from './scans-api.ts';

const event = z.object({
  kind: z.enum(['check_in', 'check_out', 'refused']),
  gate: z.string(),
  at: z.iso.datetime(),
  /** Empty when the guard's details were erased, and for the paper logbook. */
  guard: z.string().nullable(),
});
export type LogEvent = z.infer<typeof event>;

const entry = z.object({
  kind: z.enum(['visit', 'refused', 'logbook']),
  id: z.number(),
  visitorName: z.string(),
  type: passType.nullable(),
  people: z.number().nullable(),
  plateNumber: z.string().nullable(),
  hoaName: z.string(),
  lotName: z.string(),
  /** Only of a visit. `no_check_out`: the pass ended and nobody checked them out. */
  status: z.enum(['in', 'out', 'no_check_out']).nullable(),
  events: z.array(event),
  reason: z.enum(REFUSAL_REASONS.map(({ value }) => value)).nullable(),
  note: z.string().nullable(),
});
export type LogEntry = z.infer<typeof entry>;

const log = pageOf(entry).extend({ day: z.iso.date(), timeZone: z.string() });
export type GateLog = z.infer<typeof log>;

const guardLog = log.extend({ gate: z.string(), checkedIn: z.number(), checkedOut: z.number() });

/** Which part of the log to show. An empty day is today, and an empty gate is all of them. */
export interface LogFilter {
  readonly day: string;
  readonly gateId: string;
}

const filled = (filter: Partial<LogFilter>) =>
  Object.fromEntries(Object.entries(filter).filter(([, value]) => value !== ''));

export function fetchGateLog(filter: LogFilter, page: number, signal: AbortSignal) {
  return apiGet(listPath('gate-log', page, filled(filter)), log, signal);
}

/** The gates to pick from in the log. */
export function fetchLogGates(signal: AbortSignal) {
  return apiGet('gate-log/gates', z.array(z.object({ id: z.number(), name: z.string() })), signal);
}

/** Today, at the gate where the guard is on duty. */
export function fetchGateToday(page: number, signal: AbortSignal) {
  return apiGet(listPath('gate-log/today', page), guardLog, signal);
}

/** Every call is written to the HOA's audit trail. */
export function fetchSupportGateLog(hoaId: string, day: string, page: number) {
  return apiGet(listPath(`hoas/${encodeURIComponent(hoaId)}/gate-log`, page, filled({ day })), log);
}
