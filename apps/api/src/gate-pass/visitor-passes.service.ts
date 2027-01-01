import { Injectable, type OnModuleInit } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { hoas, lots } from '../auth/auth.schema.js';
import { featureIsOn } from '../auth/hoa-features.js';
import { HoaScope } from '../auth/hoa-scope.js';
import { VisitorLinkExpiredError } from '../map/map-errors.js';
import { MapVisitorAccess } from '../map/map-visitor-access.js';
import { VisitorRequestsService } from '../map/visitor-requests.service.js';
import { billingBasics } from '../payments/dues-settings.service.js';
import { gatesForLot } from './gate-coverage.js';
import { passes, type PassStatus, type PassType } from './gate-pass.schema.js';
import { PassCodes } from './pass-codes.js';
import { isUsable } from './pass-status.js';

/** What a visitor sees of their pass. Nothing about who made it, and no note or plate number. */
export interface VisitorPassView {
  readonly visitorName: string;
  readonly type: PassType;
  readonly people: number;
  /** Only of household staff: the days of the week, from Sunday as 0, and from when to when. */
  readonly workDays: readonly number[] | null;
  readonly workFrom: string | null;
  readonly workTo: string | null;
  /** Since when the guard lets nobody in with it. Only for household staff. */
  readonly pausedAt: Date | null;
  readonly startsAt: Date;
  readonly endsAt: Date;
  /** `active`, or `waiting_approval` while an admin still has to approve it. */
  readonly status: PassStatus;
  readonly hoaName: string;
  readonly lotName: string;
  readonly timeZone: string;
  /** The gates of the village that let the visitor in, by name. */
  readonly gates: readonly string[];
  /** Empty until an admin has approved the pass. */
  readonly backupCode: string | null;
}

/** The link of a pass, which a visitor opens without an account (passes spec, "Pass link"). */
@Injectable()
export class VisitorPassesService implements OnModuleInit {
  constructor(
    private readonly scope: HoaScope,
    private readonly codes: PassCodes,
    private readonly requests: VisitorRequestsService,
    private readonly access: MapVisitorAccess,
  ) {}

  onModuleInit(): void {
    this.access.use(async (token) => {
      const pass = await this.find(token);
      // The map shows a lot of the village, so not before the visitor may come.
      return pass?.status === 'active' && pass.pausedAt === null
        ? {
            hoaId: pass.hoaId,
            lotId: pass.lotId,
            gateNames: pass.gates,
            expiresAt: pass.endsAt,
          }
        : null;
    });
  }

  /** Ended, cancelled, changed or made up: every link that does not work gets the same answer. */
  async open(token: string, address: string): Promise<VisitorPassView> {
    await this.requests.count(token, address);
    const pass = await this.find(token);
    if (pass === null) {
      throw new VisitorLinkExpiredError();
    }
    const { hoaId, lotId: _lotId, codeSeed, ...shown } = pass;
    const { timeZone } = await this.scope.run(hoaId, billingBasics);
    return {
      ...shown,
      timeZone,
      backupCode: pass.status === 'active' ? this.codes.codesFor(codeSeed).backupCode : null,
    };
  }

  /** The pass of a link, if it can still be used or still waits for approval. */
  private find(token: string, now = new Date()) {
    // Nobody is signed in, so the token is all that says which HOA it is.
    return this.scope.runAcrossHoas(async (tx) => {
      const [pass] = await tx
        .select({
          hoaId: passes.hoaId,
          lotId: passes.lotId,
          visitorName: passes.visitorName,
          type: passes.type,
          people: passes.people,
          workDays: passes.workDays,
          workFrom: passes.workFrom,
          workTo: passes.workTo,
          pausedAt: passes.pausedAt,
          startsAt: passes.startsAt,
          endsAt: passes.endsAt,
          status: passes.status,
          codeSeed: passes.codeSeed,
          hoaName: hoas.name,
          lotName: lots.name,
        })
        .from(passes)
        .innerJoin(hoas, eq(hoas.id, passes.hoaId))
        .innerJoin(lots, eq(lots.id, passes.lotId))
        .where(
          and(
            eq(passes.linkTokenHash, this.codes.hash(token)),
            isUsable(now),
            featureIsOn(passes.hoaId, 'gate_passes'),
          ),
        );
      if (pass === undefined) {
        return null;
      }
      const gates = await gatesForLot(tx, pass.lotId, 'village');
      return { ...pass, gates: gates.map(({ name }) => name) };
    });
  }
}
