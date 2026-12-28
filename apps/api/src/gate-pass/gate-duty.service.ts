import { Injectable } from '@nestjs/common';
import { and, asc, eq, sql } from 'drizzle-orm';
import type { Caller } from '../auth/caller.js';
import { type HoaData, HoaScope } from '../auth/hoa-scope.js';
import { NotAssignedToGateError } from './gate-pass-errors.js';
import { gateDuties, gates, guardAssignments } from './gate-pass.schema.js';
import { type GateView, withAreas } from './gates.service.js';

export interface DutyView {
  /** Where the guard is on duty on this phone. Empty until they choose. */
  readonly gateId: number | null;
  /** The gates they are assigned to, by name. */
  readonly gates: readonly GateView[];
}

/** Which gate a guard is on duty at (estates spec, "Guard assignments"). Each phone they sign in on has its own. */
@Injectable()
export class GateDutyService {
  constructor(private readonly scope: HoaScope) {}

  get(caller: Caller, sessionId: number): Promise<DutyView> {
    return this.scope.runFor(caller, async (data) => {
      const assigned = await data.tx
        .select({ id: gates.id, name: gates.name, dutyId: gateDuties.id })
        .from(guardAssignments)
        .innerJoin(gates, eq(gates.id, guardAssignments.gateId))
        .leftJoin(
          gateDuties,
          and(
            eq(gateDuties.assignmentId, guardAssignments.id),
            eq(gateDuties.sessionId, sessionId),
          ),
        )
        .where(ownAssignments(data, caller))
        .orderBy(sql`${gates.name} COLLATE natural_order`, asc(gates.id));
      return {
        gateId: assigned.find(({ dutyId }) => dutyId !== null)?.id ?? null,
        gates: await withAreas(
          data,
          assigned.map(({ id, name }) => ({ id, name })),
        ),
      };
    });
  }

  /** Goes on duty at a gate, and so off duty at the one before. */
  async start(caller: Caller, sessionId: number, gateId: number): Promise<void> {
    await this.scope.runFor(caller, async (data) => {
      await data.get(gates, gateId);
      const [assignment] = await data.tx
        .select({ id: guardAssignments.id })
        .from(guardAssignments)
        .where(and(ownAssignments(data, caller), eq(guardAssignments.gateId, gateId)))
        // An admin who takes the guard off this gate now has to wait, and then ends this duty too.
        .for('key share');
      if (assignment === undefined) {
        throw new NotAssignedToGateError();
      }
      await data.tx
        .insert(gateDuties)
        .values({ hoaId: data.hoaId, sessionId, assignmentId: assignment.id })
        .onConflictDoUpdate({
          target: gateDuties.sessionId,
          set: { assignmentId: assignment.id, createdAt: sql`now()` },
        });
    });
  }
}

function ownAssignments(data: HoaData, { membership }: Caller) {
  return data.owns(guardAssignments, eq(guardAssignments.membershipId, membership?.id ?? 0));
}
