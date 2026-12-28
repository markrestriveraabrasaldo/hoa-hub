import { Injectable } from '@nestjs/common';
import { asc, eq, inArray, sql } from 'drizzle-orm';
import { type Named, ownedAreas, type OwnedArea } from '../auth/areas.service.js';
import type { Page, PageInput } from '../auth/auth-input.js';
import { accounts, memberships } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import { type HoaData, HoaScope } from '../auth/hoa-scope.js';
import { postgresCode, UNIQUE_VIOLATION } from '../database/postgres-error.js';
import { InvalidInputError, NotFoundError } from '../errors/app-errors.js';
import { GATE_AUDIT_ACTIONS, recordGateEvent } from './gate-pass-audit.js';
import { gateCoverages, gates, guardAssignments } from './gate-pass.schema.js';

/** A gate and the villages and phases it covers. */
export interface GateView extends Named {
  readonly areas: readonly OwnedArea[];
}

/** A gate as an HOA Admin sees it. Guards go by their membership's id. */
export interface AdminGateView extends GateView {
  readonly guards: readonly Named[];
}

export interface GateInput {
  readonly name: string;
  readonly areaIds: readonly number[];
  readonly guardIds: readonly number[];
}

interface Guard extends Named {
  readonly accountId: number;
}

/** An HOA's own gates, for its admins (estates spec, "Gates cover areas" and "Guard assignments"). */
@Injectable()
export class GatesService {
  constructor(private readonly scope: HoaScope) {}

  list(caller: Caller, { page, pageSize }: PageInput): Promise<Page<AdminGateView>> {
    return this.scope.runFor(caller, async (data) => {
      const found = await data.tx
        .select({ id: gates.id, name: gates.name })
        .from(gates)
        .where(data.owns(gates))
        .orderBy(sql`${gates.name} COLLATE natural_order`, asc(gates.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize);
      const covered = await withAreas(data, found);
      const assigned = await data.tx
        .select({ gateId: guardAssignments.gateId, id: guardAssignments.membershipId })
        .from(guardAssignments)
        .where(
          data.owns(
            guardAssignments,
            inArray(
              guardAssignments.gateId,
              found.map(({ id }) => id),
            ),
          ),
        );
      // Only guards who are still in the HOA.
      const guards = await guardsOf(data);
      return {
        items: covered.map((gate) => ({
          ...gate,
          guards: guards
            .filter(({ id }) => assigned.some((row) => row.gateId === gate.id && row.id === id))
            .map(({ id, name }) => ({ id, name })),
        })),
        total: await data.tx.$count(gates, data.owns(gates)),
      };
    });
  }

  /** What a gate of this HOA can cover. */
  areas(caller: Caller, { page, pageSize }: PageInput): Promise<Page<Named>> {
    return this.scope.runFor(caller, async (data) => {
      const owned = await ownedAreas(data);
      return { items: owned.slice((page - 1) * pageSize, page * pageSize), total: owned.length };
    });
  }

  /** Who can be put at a gate. */
  guards(caller: Caller, { page, pageSize }: PageInput): Promise<Page<Named>> {
    return this.scope.runFor(caller, async (data) => {
      const guards = await guardsOf(data);
      return {
        items: guards
          .slice((page - 1) * pageSize, page * pageSize)
          .map(({ id, name }) => ({ id, name })),
        total: guards.length,
      };
    });
  }

  create(caller: Caller, input: GateInput): Promise<{ readonly id: number }> {
    return this.save(caller, input, async (data) => {
      const [gate] = await data.tx
        .insert(gates)
        .values({ hoaId: data.hoaId, name: input.name })
        .returning({ id: gates.id });
      if (gate === undefined) {
        throw new Error('The database did not return the new gate.');
      }
      await recordGateEvent(
        data,
        caller,
        GATE_AUDIT_ACTIONS.created,
        { gateId: gate.id },
        { gate: input.name },
      );
      return gate;
    });
  }

  /** Gives a gate this name, this coverage and these guards. */
  async change(caller: Caller, gateId: number, input: GateInput): Promise<void> {
    await this.save(caller, input, async (data) => {
      // Two admins who change one gate queue here, so the trail says what each did.
      const [gate] = await data.tx
        .select({ id: gates.id, name: gates.name })
        .from(gates)
        .where(data.owns(gates, eq(gates.id, gateId)))
        .for('update');
      if (gate === undefined) {
        throw new NotFoundError();
      }
      if (gate.name !== input.name) {
        await data.tx
          .update(gates)
          .set({ name: input.name })
          .where(data.owns(gates, eq(gates.id, gateId)));
        await recordGateEvent(
          data,
          caller,
          GATE_AUDIT_ACTIONS.renamed,
          { gateId },
          { gate: input.name, from: gate.name },
        );
      }
      return gate;
    });
  }

  private async save(
    caller: Caller,
    input: GateInput,
    write: (data: HoaData) => Promise<{ readonly id: number }>,
  ): Promise<{ readonly id: number }> {
    try {
      return await this.scope.runFor(caller, async (data) => {
        const { id } = await write(data);
        const gate = { id, name: input.name };
        await setCoverage(data, caller, gate, input.areaIds);
        await setGuards(data, caller, gate, input.guardIds);
        return { id };
      });
    } catch (error) {
      throw postgresCode(error) === UNIQUE_VIOLATION
        ? new InvalidInputError([
            { field: 'name', message: 'Your HOA already has a gate with this name.' },
          ])
        : error;
    }
  }
}

/** These gates with what each covers, by name. Leaves out areas the HOA no longer owns. */
export async function withAreas(data: HoaData, found: readonly Named[]): Promise<GateView[]> {
  const rows = await data.tx
    .select({ gateId: gateCoverages.gateId, areaId: gateCoverages.areaId })
    .from(gateCoverages)
    .where(
      data.owns(
        gateCoverages,
        inArray(
          gateCoverages.gateId,
          found.map(({ id }) => id),
        ),
      ),
    );
  const owned = await ownedAreas(data);
  return found.map((gate) => ({
    ...gate,
    areas: owned.filter(({ id }) =>
      rows.some((row) => row.gateId === gate.id && row.areaId === id),
    ),
  }));
}

/** An HOA's gate only covers areas that HOA owns. */
async function setCoverage(
  data: HoaData,
  caller: Caller,
  gate: Named,
  areaIds: readonly number[],
): Promise<void> {
  const owned = await ownedAreas(data);
  if (areaIds.some((asked) => !owned.some(({ id }) => id === asked))) {
    throw new InvalidInputError([
      { field: 'areaIds', message: 'A gate can only cover areas your HOA owns.' },
    ]);
  }
  const [before] = await withAreas(data, [gate]);
  await data.tx
    .delete(gateCoverages)
    .where(data.owns(gateCoverages, eq(gateCoverages.gateId, gate.id)));
  await data.tx
    .insert(gateCoverages)
    .values(
      [...new Set(areaIds)].map((areaId) => ({ hoaId: data.hoaId, gateId: gate.id, areaId })),
    );

  const had = (before?.areas ?? []).map(({ id }) => id);
  const added = namesOf(owned, ({ id }) => areaIds.includes(id) && !had.includes(id));
  const removed = namesOf(owned, ({ id }) => had.includes(id) && !areaIds.includes(id));
  if (added.length > 0 || removed.length > 0) {
    await recordGateEvent(
      data,
      caller,
      GATE_AUDIT_ACTIONS.coverageChanged,
      { gateId: gate.id },
      { gate: gate.name, added, removed },
    );
  }
}

/** Taking a guard off a gate also ends their duty there, on every phone. */
async function setGuards(
  data: HoaData,
  caller: Caller,
  gate: Named,
  guardIds: readonly number[],
): Promise<void> {
  const guards = await guardsOf(data);
  if (guardIds.some((asked) => !guards.some(({ id }) => id === asked))) {
    throw new InvalidInputError([
      { field: 'guardIds', message: 'Pick guards of your HOA from the list.' },
    ]);
  }
  const ofGate = data.owns(guardAssignments, eq(guardAssignments.gateId, gate.id));
  const before = await data.tx
    .select({ id: guardAssignments.id, membershipId: guardAssignments.membershipId })
    .from(guardAssignments)
    .where(ofGate);
  const had = new Set(before.map(({ membershipId }) => membershipId));
  const added = guards.filter(({ id }) => guardIds.includes(id) && !had.has(id));
  const dropped = before.filter(({ membershipId }) => !guardIds.includes(membershipId));

  if (added.length > 0) {
    await data.tx
      .insert(guardAssignments)
      .values(added.map(({ id }) => ({ hoaId: data.hoaId, gateId: gate.id, membershipId: id })));
  }
  if (dropped.length > 0) {
    await data.tx.delete(guardAssignments).where(
      data.owns(
        guardAssignments,
        inArray(
          guardAssignments.id,
          dropped.map(({ id }) => id),
        ),
      ),
    );
  }
  for (const { accountId } of added) {
    await recordGateEvent(
      data,
      caller,
      GATE_AUDIT_ACTIONS.guardAssigned,
      { accountId },
      { gate: gate.name },
    );
  }
  // Someone the HOA removed is not in `guards`: their removal is in the trail already.
  const taken = new Set(dropped.map(({ membershipId }) => membershipId));
  for (const { accountId } of guards.filter(({ id }) => taken.has(id))) {
    await recordGateEvent(
      data,
      caller,
      GATE_AUDIT_ACTIONS.guardUnassigned,
      { accountId },
      { gate: gate.name },
    );
  }
}

/** The HOA's guards, by name. */
function guardsOf(data: HoaData): Promise<Guard[]> {
  return data.tx
    .select({ id: memberships.id, name: accounts.name, accountId: memberships.accountId })
    .from(memberships)
    .innerJoin(accounts, eq(accounts.id, memberships.accountId))
    .where(
      data.owns(memberships, eq(memberships.role, 'security'), eq(memberships.status, 'active')),
    )
    .orderBy(asc(accounts.name), asc(memberships.id));
}

function namesOf(owned: readonly Named[], keep: (area: Named) => boolean): string[] {
  return owned.filter(keep).map(({ name }) => name);
}
