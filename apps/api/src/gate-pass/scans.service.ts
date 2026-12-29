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
import { saveCheckIn, savedEvent } from './check-ins.js';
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
import {
  NotificationsService,
  notifyAdmins,
  type SavedNotifications,
} from './notifications.service.js';
import { PassCodes } from './pass-codes.js';
import { statusAt } from './pass-status.js';
import { type Refusal, saveRefusal } from './refusals.js';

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

/** What came of refusing entry. */
export interface RefusalView extends ScanView {
  /** Empty when the pass was no good any more, for the reason in `result`. */
  readonly refusedAt: Date | null;
}

export interface RefusalInput {
  readonly code: string;
  readonly refusal: Refusal;
  readonly requestKey: string;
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
/** What was saved, if anything, and whom to email about it. */
interface Saved {
  readonly at: Date;
  readonly alerts?: SavedNotifications;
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
    const { view } = await this.atGate(caller, sessionId, code, (found) => answerFor(found, now));
    return view;
  }

  /** Lets the visitor in (gate-check spec, "Check in"), or says why not. */
  async checkIn(
    caller: Caller,
    sessionId: number,
    { code, idTypes, requestKey }: CheckInInput,
    now = new Date(),
  ): Promise<CheckInView> {
    const { view, savedAt } = await this.decide(
      { caller, sessionId, code, requestKey, kind: 'check_in', now },
      async ({ data, pass, gate }) => {
        if (idTypes.length !== pass.people) {
          throw new IdChecksIncompleteError(pass.people);
        }
        const at = await saveCheckIn(data, {
          passId: pass.id,
          multiDay: pass.multiDay,
          today: dayIn(pass.timeZone, now),
          gate,
          caller,
          idTypes,
          requestKey,
        });
        return { at };
      },
    );
    return { ...view, checkedInAt: savedAt };
  }

  /** Sends the visitor away (gate-check spec, "Refuse entry"). The pass stays as it is. */
  async refuse(
    caller: Caller,
    sessionId: number,
    { code, refusal, requestKey }: RefusalInput,
    now = new Date(),
  ): Promise<RefusalView> {
    const { view, savedAt } = await this.decide(
      { caller, sessionId, code, requestKey, kind: 'refused', now },
      ({ data, pass, gate }) =>
        saveRefusal(data, {
          pass,
          gate,
          gateOwner: ownerDataOf(data.tx, gate),
          caller,
          refusal,
          requestKey,
        }),
    );
    return { ...view, refusedAt: savedAt };
  }

  /**
   * Does `save` for a pass that is still valid at this gate, once for each
   * request key. Since the scan it can have been cancelled, or used elsewhere.
   */
  private decide(
    {
      caller,
      sessionId,
      code,
      requestKey,
      kind,
      now,
    }: {
      readonly caller: Caller;
      readonly sessionId: number;
      readonly code: string;
      readonly requestKey: string;
      readonly kind: 'check_in' | 'refused';
      readonly now: Date;
    },
    save: (found: Found) => Promise<Saved>,
  ): Promise<{ view: ScanView; savedAt: Date | null }> {
    return this.atGate(
      caller,
      sessionId,
      code,
      async ({ data, pass: { id: passId, timeZone }, gate }) => {
        // Decisions about one pass, and a member who changes it, wait here for each other.
        const [locked] = await data.tx
          .select()
          .from(passes)
          .where(data.owns(passes, eq(passes.id, passId)))
          .for('update');
        if (locked === undefined) {
          throw new NotFoundError();
        }
        const savedAt = await savedEvent(data, kind, { passId, caller, requestKey });
        if (savedAt !== undefined) {
          return { ...only('valid'), saved: { at: savedAt } };
        }
        const found = { data, pass: { ...locked, timeZone }, gate };
        const answer = await answerFor(found, now);
        return answer.result === 'valid' ? { ...answer, saved: await save(found) } : answer;
      },
      kind === 'check_in' ? 'visitor_checked_in' : 'entry_refused',
    );
  }

  /** Finds the pass of a code for the guard on duty, and does `work` with it in the same transaction. */
  private async atGate(
    caller: Caller,
    sessionId: number,
    code: string | null,
    work: (found: Found) => Promise<Answer & { readonly saved?: Saved }>,
    savedAs?: string,
  ): Promise<{ view: ScanView; savedAt: Date | null }> {
    const gate = await this.duty.gateOf(caller, sessionId);
    // It looks in every HOA, because a gate of an estate lets visitors in for many of them.
    const { passId, minutes, alerts, saved, ...answer } = await this.scope.runAcrossHoas(
      async (tx) => {
        const none = {
          passId: null,
          result: 'not_found' as const,
          otherGates: [],
          pass: null,
          saved: undefined,
        };
        const paused = await minutesPaused(tx, caller.accountId);
        if (paused > 0) {
          return { ...none, minutes: paused, alerts: undefined };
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
                ? undefined
                : await notifyAdmins(ownerDataOf(tx, gate), {
                    kind: 'scans_paused',
                    gateName: gate.name,
                    guardAccountId: caller.accountId,
                  }),
          };
        }
        const data = new HoaData(tx, pass.hoaId);
        const shown = await shownOf(data, pass);
        const done = await work({ data, pass: { ...pass, timeZone: shown.timeZone }, gate });
        return {
          passId: pass.id,
          result: done.result,
          otherGates: done.otherGates,
          pass: shown,
          minutes: 0,
          saved: done.saved,
          alerts: done.saved?.alerts,
        };
      },
    );
    const who = { gateId: gate.id, accountId: caller.accountId };
    if (alerts !== undefined) {
      this.notifications.sendSoon(alerts);
    }
    if (minutes > 0) {
      if (alerts !== undefined) {
        this.logger.warn('scans_paused', who);
      }
      // Only now, because an error inside the transaction would undo the count.
      throw new ScansPausedError(minutes);
    }
    // Ids only: nothing about the visitor goes into a log.
    this.logger.event(saved === undefined ? 'pass_scanned' : (savedAs ?? 'pass_scanned'), {
      result: answer.result,
      ...who,
      ...(passId === null ? {} : { passId }),
    });
    return { view: { gate: gate.name, ...answer }, savedAt: saved?.at ?? null };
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
