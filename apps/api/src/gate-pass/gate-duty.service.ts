import { Injectable } from '@nestjs/common';
import { and, asc, eq, sql } from 'drizzle-orm';
import { type Caller, placeIdOf } from '../auth/caller.js';
import { HoaScope, type OwnerData } from '../auth/hoa-scope.js';
import { NotAssignedToGateError, NotOnDutyError } from './gate-pass-errors.js';
import { gateDuties, type GateKind, gates, guardAssignments } from './gate-pass.schema.js';
import { type GateView, withAreas } from './gates.service.js';

export interface DutyView {
  /** Where the guard is on duty on this phone. Empty until they choose. */
  readonly gateId: number | null;
  /** The gates they are assigned to, by name. */
  readonly gates: readonly GateView[];
}

/** The gate where a guard is on duty. */
export interface DutyGate {
  readonly id: number;
  readonly name: string;
  readonly kind: GateKind;
  /** Whose gate it is: an HOA's or an estate's. */
  readonly hoaId: number | null;
  readonly estateId: number | null;
}

/** Which gate a guard is on duty at (estates spec, "Guard assignments"). Each phone they sign in on has its own. */
@Injectable()
export class GateDutyService {
  constructor(private readonly scope: HoaScope) {}

  get(caller: Caller, sessionId: number): Promise<DutyView> {
    return this.scope.runForOwner(caller, async (data) => {
      const assigned = await data.tx
        .select({ id: gates.id, name: gates.name, kind: gates.kind, dutyId: gateDuties.id })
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
          assigned.map(({ id, name, kind }) => ({ id, name, kind })),
        ),
      };
    });
  }

  /** Where the guard is on duty on this phone. Refuses one who has not chosen, for what is only done at a gate. */
  gateOf(caller: Caller, sessionId: number): Promise<DutyGate> {
    return this.scope.runForOwner(caller, async (data) => {
      const [gate] = await data.tx
        .select({
          id: gates.id,
          name: gates.name,
          kind: gates.kind,
          hoaId: gates.hoaId,
          estateId: gates.estateId,
        })
        .from(gateDuties)
        .innerJoin(guardAssignments, eq(guardAssignments.id, gateDuties.assignmentId))
        .innerJoin(gates, eq(gates.id, guardAssignments.gateId))
        .where(and(ownAssignments(data, caller), eq(gateDuties.sessionId, sessionId)));
      if (gate === undefined) {
        throw new NotOnDutyError();
      }
      return gate;
    });
  }

  /** Goes on duty at a gate, and so off duty at the one before. */
  async start(caller: Caller, sessionId: number, gateId: number): Promise<void> {
    await this.scope.runForOwner(caller, async (data) => {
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
        .values({ ...data.owner, sessionId, assignmentId: assignment.id })
        .onConflictDoUpdate({
          target: gateDuties.sessionId,
          set: { assignmentId: assignment.id, createdAt: sql`now()` },
        });
    });
  }
}

function ownAssignments(data: OwnerData, caller: Caller) {
  return data.owns(guardAssignments, eq(guardAssignments.membershipId, placeIdOf(caller) ?? 0));
}
