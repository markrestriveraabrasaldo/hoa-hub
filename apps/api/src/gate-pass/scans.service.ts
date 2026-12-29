import { Injectable } from '@nestjs/common';
import { and, eq, or } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { areas, hoaAreas, hoas, lots } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import {
  EstateData,
  HoaData,
  HoaScope,
  type OwnerData,
  type Transaction,
} from '../auth/hoa-scope.js';
import { NotFoundError } from '../errors/app-errors.js';
import { AppLogger } from '../logging/app-logger.js';
import { billingBasics } from '../payments/dues-settings.service.js';
import { dayIn } from '../payments/hoa-calendar.js';
import { savedCheckIn, saveCheckIn } from './check-ins.js';
import { IdChecksIncompleteError, ScansPausedError } from './gate-pass-errors.js';
import { checkGate } from './gate-coverage.js';
import { type DutyGate, GateDutyService } from './gate-duty.service.js';
import {
  gateEvents,
  gates,
  type IdType,
  passes,
  type PassType,
  visits,
} from './gate-pass.schema.js';
import { countWrongScan, minutesPaused } from './guessing-limit.js';
import { NotificationsService, notifyAdmins } from './notifications.service.js';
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

/** What came of a check-in. */
export interface CheckInView extends ScanView {
  /** Empty when the visitor may not come in, for the reason in `result`. */
  readonly checkedInAt: Date | null;
}

export interface CheckInInput {
  readonly code: string;
  /** One for each person. */
  readonly idTypes: readonly IdType[];
  readonly requestKey: string;
}

type Pass = typeof passes.$inferSelect;
/** The pass that a guard holds, and the gate where they are. */
interface Found {
  readonly data: HoaData;
  readonly pass: Pass & { readonly timeZone: string };
  readonly gate: DutyGate;
}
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
    private readonly notifications: NotificationsService,
    private readonly logger: AppLogger,
  ) {}

  /** `code` is empty for a QR code that is no visitor's link. That is a wrong code like any other. */
  async scan(
    caller: Caller,
    sessionId: number,
    code: string | null,
    now = new Date(),
  ): Promise<ScanView> {
    const { checkedInAt: _, ...view } = await this.atGate(
      caller,
      sessionId,
      code,
      async (found) => ({
        ...(await answerFor(found, now)),
        checkedInAt: null,
      }),
    );
    return view;
  }

  /**
   * Lets the visitor in (gate-check spec, "Check in"), or says why not: since
   * the scan the pass can have been cancelled, or used at another gate.
   */
  checkIn(
    caller: Caller,
    sessionId: number,
    { code, idTypes, requestKey }: CheckInInput,
    now = new Date(),
  ): Promise<CheckInView> {
    return this.atGate(caller, sessionId, code, async ({ data, pass: { id: passId }, gate }) => {
      // Check-ins of one pass, and a member who changes it, wait here for each other.
      const [locked] = await data.tx
        .select()
        .from(passes)
        .where(data.owns(passes, eq(passes.id, passId)))
        .for('update');
      if (locked === undefined) {
        throw new NotFoundError();
      }
      const saved = await savedCheckIn(data, { passId, caller, requestKey });
      if (saved !== undefined) {
        return { ...only('valid'), checkedInAt: saved };
      }
      const { timeZone } = await billingBasics(data);
      const pass = { ...locked, timeZone };
      const answer = await answerFor({ data, pass, gate }, now);
      if (answer.result !== 'valid') {
        return { ...answer, checkedInAt: null };
      }
      if (idTypes.length !== pass.people) {
        throw new IdChecksIncompleteError(pass.people);
      }
      return {
        ...answer,
        checkedInAt: await saveCheckIn(data, {
          passId,
          multiDay: pass.multiDay,
          today: dayIn(timeZone, now),
          gate,
          caller,
          idTypes,
          requestKey,
        }),
      };
    });
  }

  /** Finds the pass of a code for the guard on duty, and does `work` with it in the same transaction. */
  private async atGate(
    caller: Caller,
    sessionId: number,
    code: string | null,
    work: (found: Found) => Promise<Answer & { readonly checkedInAt: Date | null }>,
  ): Promise<CheckInView> {
    const gate = await this.duty.gateOf(caller, sessionId);
    // It looks in every HOA, because a gate of an estate lets visitors in for many of them.
    const { passId, minutes, alerts, ...answer } = await this.scope.runAcrossHoas(async (tx) => {
      const none = {
        passId: null,
        result: 'not_found' as const,
        otherGates: [],
        pass: null,
        checkedInAt: null,
      };
      const paused = await minutesPaused(tx, caller.accountId);
      if (paused > 0) {
        return { ...none, minutes: paused, alerts: null };
      }
      const [pass] = code === null ? [] : await tx.select().from(passes).where(this.has(code));
      // A pass from elsewhere gives the same answer as none, so a guard learns nothing about it (SEC-2).
      if (pass === undefined || !(await isServedAt(tx, gate, pass.hoaId))) {
        const pausedNow = await countWrongScan(tx, caller.accountId);
        return {
          ...none,
          minutes: pausedNow,
          alerts:
            pausedNow === 0
              ? null
              : await notifyAdmins(ownerDataOf(tx, gate), {
                  kind: 'scans_paused',
                  gateName: gate.name,
                  guardAccountId: caller.accountId,
                }),
        };
      }
      const data = new HoaData(tx, pass.hoaId);
      const shown = await shownOf(data, pass);
      return {
        passId: pass.id,
        ...(await work({ data, pass: { ...pass, timeZone: shown.timeZone }, gate })),
        pass: shown,
        minutes: 0,
        alerts: null,
      };
    });
    const who = { gateId: gate.id, accountId: caller.accountId };
    if (alerts !== null) {
      this.logger.warn('scans_paused', who);
      this.notifications.sendSoon(alerts);
    }
    if (minutes > 0) {
      // Only now, because an error inside the transaction would undo the count.
      throw new ScansPausedError(minutes);
    }
    // Ids only: nothing about the visitor goes into a log.
    this.logger.event(answer.checkedInAt === null ? 'pass_scanned' : 'visitor_checked_in', {
      result: answer.result,
      ...who,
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

function ownerDataOf(tx: Transaction, { hoaId, estateId }: DutyGate): OwnerData {
  if (hoaId !== null) {
    return new HoaData(tx, hoaId);
  }
  if (estateId !== null) {
    return new EstateData(tx, estateId);
  }
  // The table refuses such a gate.
  throw new Error('A gate belongs to an HOA or an estate.');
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
async function answerFor({ data, pass, gate }: Found, now: Date): Promise<Answer> {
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
function checkInsOf(data: HoaData, { id, multiDay, timeZone }: Found['pass'], now: Date) {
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
    .where(
      data.owns(
        visits,
        eq(visits.passId, id),
        multiDay ? eq(visits.day, dayIn(timeZone, now)) : undefined,
      ),
    );
}
