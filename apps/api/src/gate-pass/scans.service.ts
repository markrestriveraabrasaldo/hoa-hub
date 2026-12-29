import { Injectable } from '@nestjs/common';
import { and, eq, or } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { areas, hoaAreas, hoas, lots } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import { HoaData, HoaScope, type Transaction } from '../auth/hoa-scope.js';
import { AppLogger } from '../logging/app-logger.js';
import { billingBasics } from '../payments/dues-settings.service.js';
import { checkGate } from './gate-coverage.js';
import { type DutyGate, GateDutyService } from './gate-duty.service.js';
import { gateEvents, gates, passes, type PassType, visits } from './gate-pass.schema.js';
import { PassCodes } from './pass-codes.js';
import { statusAt } from './pass-status.js';

export type ScanResult =
  | 'valid'
  | 'not_yet_valid'
  | 'expired'
  | 'cancelled'
  | 'not_approved'
  | 'already_used'
  | 'checked_in_elsewhere'
  | 'wrong_gate'
  | 'not_found';

/** What a guard sees of a pass. Nothing about the people who live at the lot. */
export interface ScannedPass {
  readonly visitorName: string;
  readonly type: PassType;
  readonly note: string | null;
  readonly people: number;
  readonly plateNumber: string | null;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly hoaName: string;
  readonly lotName: string;
  readonly timeZone: string;
}

/** One answer for one gate (gate-check spec, "Scan a pass"). */
export interface ScanView {
  readonly result: ScanResult;
  /** The gate it was checked for. */
  readonly gate: string;
  /** `wrong_gate`: where the pass can be used. `checked_in_elsewhere`: where the visitor came in. */
  readonly otherGates: readonly string[];
  /** Empty for `not_found`. */
  readonly pass: ScannedPass | null;
}

type Pass = typeof passes.$inferSelect;
interface Answer {
  readonly result: ScanResult;
  readonly otherGates: readonly string[];
}

const BACKUP_CODE = /^[0-9A-Z]{8}$/;

/** What a guard learns when they scan a pass, or type its backup code, at the gate where they are on duty. */
@Injectable()
export class ScansService {
  constructor(
    private readonly scope: HoaScope,
    private readonly duty: GateDutyService,
    private readonly codes: PassCodes,
    private readonly logger: AppLogger,
  ) {}

  async scan(caller: Caller, sessionId: number, code: string, now = new Date()): Promise<ScanView> {
    const gate = await this.duty.gateOf(caller, sessionId);
    // It looks in every HOA, because a gate of an estate lets visitors in for many of them.
    const { passId, ...answer } = await this.scope.runAcrossHoas(async (tx) => {
      const [pass] = await tx.select().from(passes).where(this.has(code));
      // A pass from elsewhere gives the same answer as none, so a guard learns nothing about it (SEC-2).
      if (pass === undefined || !(await isServedAt(tx, gate, pass.hoaId))) {
        return { passId: null, result: 'not_found' as const, otherGates: [], pass: null };
      }
      const data = new HoaData(tx, pass.hoaId);
      const shown = await shownOf(data, pass);
      return {
        passId: pass.id,
        ...(await answerFor(data, { ...pass, timeZone: shown.timeZone }, gate, now)),
        pass: shown,
      };
    });
    // Ids only: nothing about the visitor goes into a log.
    this.logger.event('pass_scanned', {
      result: answer.result,
      gateId: gate.id,
      accountId: caller.accountId,
      ...(passId === null ? {} : { passId }),
    });
    return { gate: gate.name, ...answer };
  }

  /** Typed by hand, a backup code can have spaces, dashes and small letters. */
  private has(code: string) {
    const typed = code.replaceAll(/[\s-]/g, '').toUpperCase();
    return BACKUP_CODE.test(typed)
      ? eq(passes.backupCodeHash, this.codes.hash(typed))
      : eq(passes.linkTokenHash, this.codes.hash(code));
  }
}

const villages = alias(areas, 'villages');

/** Whether the gate is of this HOA, or of the estate that this HOA has its village or phase in. */
async function isServedAt(tx: Transaction, gate: DutyGate, hoaId: number): Promise<boolean> {
  if (gate.estateId === null) {
    return gate.hoaId === hoaId;
  }
  const [inEstate] = await tx
    .select({ id: hoaAreas.id })
    .from(hoaAreas)
    .innerJoin(areas, eq(areas.id, hoaAreas.areaId))
    .innerJoin(villages, or(eq(villages.id, areas.id), eq(villages.id, areas.parentId)))
    .where(and(eq(hoaAreas.hoaId, hoaId), eq(villages.estateId, gate.estateId)))
    .limit(1);
  return inEstate !== undefined;
}

async function shownOf(data: HoaData, pass: Pass): Promise<ScannedPass> {
  const { visitorName, type, note, people, plateNumber, startsAt, endsAt } = pass;
  const { name: lotName } = await data.get(lots, pass.lotId);
  const [hoa] = await data.tx.select({ name: hoas.name }).from(hoas).where(eq(hoas.id, data.hoaId));
  return {
    visitorName,
    type,
    note,
    people,
    plateNumber,
    startsAt,
    endsAt,
    hoaName: hoa?.name ?? '',
    lotName,
    timeZone: (await billingBasics(data)).timeZone,
  };
}

/** The first thing that keeps the visitor out. A pass that is over comes first, because no other gate would help. */
async function answerFor(
  data: HoaData,
  pass: Pass & { readonly timeZone: string },
  gate: DutyGate,
  now: Date,
): Promise<Answer> {
  const status = statusAt(pass, now);
  if (status !== 'active') {
    return only(CLOSED[status]);
  }
  const place = await checkGate(data.tx, { gateId: gate.id, lotId: pass.lotId });
  if (!place.valid) {
    return { result: 'wrong_gate', otherGates: place.rightGates.map(({ name }) => name) };
  }
  if (pass.startsAt > now) {
    return only('not_yet_valid');
  }
  const checkIns = await checkInsOf(data, pass, now);
  // The outer gate and the gate of the village are two steps of one visit. Two gates of one kind are not.
  const sameKind = checkIns.filter(({ kind }) => kind === gate.kind);
  if (
    checkIns.some(({ status: visit }) => visit !== 'in') ||
    sameKind.some(({ gateId }) => gateId === gate.id)
  ) {
    return only('already_used');
  }
  const [elsewhere] = sameKind;
  return elsewhere === undefined
    ? only('valid')
    : { result: 'checked_in_elsewhere', otherGates: [elsewhere.gateName] };
}

const CLOSED = {
  cancelled: 'cancelled',
  ended: 'expired',
  waiting_approval: 'not_approved',
  rejected: 'not_approved',
  not_approved: 'not_approved',
} as const;

function only(result: ScanResult): Answer {
  return { result, otherGates: [] };
}

/** Where the visitor came in on this pass: today on a multi-day pass, which has one entry a day, and ever on any other. */
function checkInsOf(
  data: HoaData,
  { id, multiDay, timeZone }: Pass & { readonly timeZone: string },
  now: Date,
) {
  // `2026-12-29`.
  const today = new Intl.DateTimeFormat('en-CA', { timeZone }).format(now);
  return data.tx
    .select({
      status: visits.status,
      gateId: gateEvents.gateId,
      gateName: gateEvents.gateName,
      kind: gates.kind,
    })
    .from(visits)
    .innerJoin(gateEvents, and(eq(gateEvents.visitId, visits.id), eq(gateEvents.kind, 'check_in')))
    .innerJoin(gates, eq(gates.id, gateEvents.gateId))
    .where(data.owns(visits, eq(visits.passId, id), multiDay ? eq(visits.day, today) : undefined));
}
