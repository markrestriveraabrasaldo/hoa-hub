import { Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { Caller } from '../auth/caller.js';
import { HoaScope } from '../auth/hoa-scope.js';
import { NotFoundError } from '../errors/app-errors.js';
import { PublishedMapService, type VisitorMap } from '../map/published-map.service.js';
import { GateDutyService } from './gate-duty.service.js';
import { gateEvents, passes, visits } from './gate-pass.schema.js';

/**
 * The map after a check-in (gate-check spec, "Check in"), for the guard to
 * show the visitor the way. It is asked for on its own, so a check-in never
 * waits for a map or fails with it. An estate's guard has no map of an HOA, so
 * every guard gets what the visitor gets: one gate, one lot and the way.
 */
@Injectable()
export class LotWayService {
  constructor(
    private readonly scope: HoaScope,
    private readonly duty: GateDutyService,
    private readonly published: PublishedMapService,
  ) {}

  /** The way from the gate where the guard is on duty, for a check-in that they did there. */
  async afterCheckIn(
    caller: Caller,
    sessionId: number,
    requestKey: string,
  ): Promise<{ map: VisitorMap | null }> {
    const gate = await this.duty.gateOf(caller, sessionId);
    // A gate of an estate lets visitors in for many HOAs. The check-in says which one.
    const [lot] = await this.scope.runAcrossHoas((tx) =>
      tx
        .select({ hoaId: passes.hoaId, lotId: passes.lotId })
        .from(gateEvents)
        .innerJoin(visits, eq(visits.id, gateEvents.visitId))
        .innerJoin(passes, eq(passes.id, visits.passId))
        .where(
          and(
            eq(gateEvents.guardAccountId, caller.accountId),
            eq(gateEvents.requestKey, requestKey),
            eq(gateEvents.gateId, gate.id),
            eq(gateEvents.kind, 'check_in'),
          ),
        ),
    );
    if (lot === undefined) {
      throw new NotFoundError();
    }
    return { map: await this.published.viewForVisitor({ ...lot, gateNames: [gate.name] }) };
  }
}
