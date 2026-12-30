import { Injectable } from '@nestjs/common';
import { asc, desc, eq, gt, inArray, sql } from 'drizzle-orm';
import { type Named, coverableAreas, type OwnedArea } from '../auth/areas.service.js';
import type { Page, PageInput } from '../auth/auth-input.js';
import { accounts, memberships, sessions } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import { HoaScope, type OwnerData } from '../auth/hoa-scope.js';
import { postgresCode, UNIQUE_VIOLATION } from '../database/postgres-error.js';
import { InvalidInputError, NotFoundError } from '../errors/app-errors.js';
import { GATE_AUDIT_ACTIONS, recordGateEvent } from './gate-pass-audit.js';
import {
  gateCoverages,
  gateDuties,
  type GateKind,
  gates,
  guardAssignments,
} from './gate-pass.schema.js';
import { timeZoneOf } from './news.js';

/** A gate by itself. */
export interface Gate extends Named {
  readonly kind: GateKind;
}

/** A gate and the villages and phases it covers. */
export interface GateView extends Gate {
  readonly areas: readonly OwnedArea[];
}

/** A gate as an admin sees it. Guards go by their membership's id. */
export interface AdminGateView extends GateView {
  readonly guards: readonly Named[];
  /** Who picked this gate on their phone and is still signed in there. Nobody says when they go home. */
  readonly onDuty: readonly OnDuty[];
}

export interface OnDuty extends Named {
  readonly since: Date;
  /** When their phone last asked the app for something, to the minute. */
  readonly lastUsedAt: Date;
}

export interface GateList extends Page<AdminGateView> {
  readonly timeZone: string;
}

export interface GateInput {
  /** Only an estate has to say. An HOA's gates are all at its village. */
  readonly kind?: GateKind | undefined;
  readonly name: string;
  readonly areaIds: readonly number[];
  readonly guardIds: readonly number[];
}

interface Guard extends Named {
  readonly accountId: number;
}

/** The gates of an HOA or of an estate, for its admins (estates spec, "Gates cover areas" and "Guard assignments"). */
@Injectable()
export class GatesService {
  constructor(private readonly scope: HoaScope) {}

  list(caller: Caller, { page, pageSize }: PageInput): Promise<GateList> {
    return this.scope.runForOwner(caller, async (data) => {
      const found = await data.tx
        .select({ id: gates.id, name: gates.name, kind: gates.kind })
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
      const duties = await dutiesOf(data);
      // Only guards who still work here.
      const guards = await guardsOf(data);
      return {
        items: covered.map((gate) => ({
          ...gate,
          guards: guards
            .filter(({ id }) => assigned.some((row) => row.gateId === gate.id && row.id === id))
            .map(({ id, name }) => ({ id, name })),
          onDuty: guards.flatMap(({ id, name }) =>
            duties
              .filter((duty) => duty.gateId === gate.id && duty.id === id)
              .map(({ since, lastUsedAt }) => ({ id, name, since, lastUsedAt })),
          ),
        })),
        timeZone: await timeZoneOf(data),
        total: await data.tx.$count(gates, data.owns(gates)),
      };
    });
  }

  /** What a gate of this HOA or estate can cover. */
  areas(caller: Caller, { page, pageSize }: PageInput): Promise<Page<Named>> {
    return this.scope.runForOwner(caller, async (data) => {
      const owned = await coverableAreas(data);
      return { items: owned.slice((page - 1) * pageSize, page * pageSize), total: owned.length };
    });
  }

  /** Who can be put at a gate. */
  guards(caller: Caller, { page, pageSize }: PageInput): Promise<Page<Named>> {
    return this.scope.runForOwner(caller, async (data) => {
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
        .values({ ...data.owner, kind: kindFor(data, input), name: input.name })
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
        .select({ id: gates.id, name: gates.name, kind: gates.kind })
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
      const kind = kindFor(data, input);
      if (gate.kind !== kind) {
        await data.tx
          .update(gates)
          .set({ kind })
          .where(data.owns(gates, eq(gates.id, gateId)));
        await recordGateEvent(
          data,
          caller,
          GATE_AUDIT_ACTIONS.kindChanged,
          { gateId },
          { gate: input.name, kind },
        );
      }
      return gate;
    });
  }

  private async save(
    caller: Caller,
    input: GateInput,
    write: (data: OwnerData) => Promise<{ readonly id: number }>,
  ): Promise<{ readonly id: number }> {
    try {
      return await this.scope.runForOwner(caller, async (data) => {
        const { id } = await write(data);
        const gate = { id, name: input.name };
        await setCoverage(data, caller, gate, input.areaIds);
        await setGuards(data, caller, gate, input.guardIds);
        return { id };
      });
    } catch (error) {
      throw postgresCode(error) === UNIQUE_VIOLATION
        ? new InvalidInputError([
            { field: 'name', message: 'There is already a gate with this name.' },
          ])
        : error;
    }
  }
}

/** Which kind of gate this is. Refuses an outer gate for an HOA, and an estate that does not say. */
function kindFor({ owner }: OwnerData, { kind }: GateInput): GateKind {
  if (owner.hoaId !== null && kind !== 'outer') {
    return 'village';
  }
  if (owner.hoaId !== null || kind === undefined) {
    throw new InvalidInputError([
      {
        field: 'kind',
        message:
          kind === undefined
            ? 'Pick what kind of gate this is.'
            : 'Only an estate can have an outer gate.',
      },
    ]);
  }
  return kind;
}

/** These gates with what each covers, by name. Leaves out areas the HOA no longer owns. */
export async function withAreas<T extends Named>(
  data: OwnerData,
  found: readonly T[],
): Promise<(T & Pick<GateView, 'areas'>)[]> {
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
  const owned = await coverableAreas(data);
  return found.map((gate) => ({
    ...gate,
    areas: owned.filter(({ id }) =>
      rows.some((row) => row.gateId === gate.id && row.areaId === id),
    ),
  }));
}

/** An HOA's gate only covers areas that HOA owns, and an estate's gate areas in that estate. */
async function setCoverage(
  data: OwnerData,
  caller: Caller,
  gate: Named,
  areaIds: readonly number[],
): Promise<void> {
  const owned = await coverableAreas(data);
  if (areaIds.some((asked) => !owned.some(({ id }) => id === asked))) {
    throw new InvalidInputError([
      {
        field: 'areaIds',
        message: `A gate can only cover areas ${data.owner.hoaId === null ? 'in your estate' : 'your HOA owns'}.`,
      },
    ]);
  }
  const [before] = await withAreas(data, [gate]);
  await data.tx
    .delete(gateCoverages)
    .where(data.owns(gateCoverages, eq(gateCoverages.gateId, gate.id)));
  await data.tx
    .insert(gateCoverages)
    .values([...new Set(areaIds)].map((areaId) => ({ ...data.owner, gateId: gate.id, areaId })));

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
  data: OwnerData,
  caller: Caller,
  gate: Named,
  guardIds: readonly number[],
): Promise<void> {
  const guards = await guardsOf(data);
  if (guardIds.some((asked) => !guards.some(({ id }) => id === asked))) {
    throw new InvalidInputError([{ field: 'guardIds', message: 'Pick guards from the list.' }]);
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
      .values(added.map(({ id }) => ({ ...data.owner, gateId: gate.id, membershipId: id })));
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
  // Someone who was removed is not in `guards`: their removal is in the trail already.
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

/**
 * Where each guard is on duty. Each phone has its own gate, but a guard is in
 * one place: at the gate they picked last. An old phone nobody signed out of
 * does not count.
 */
function dutiesOf(data: OwnerData) {
  return (
    data.tx
      .selectDistinctOn([guardAssignments.membershipId], {
        gateId: guardAssignments.gateId,
        id: guardAssignments.membershipId,
        since: gateDuties.createdAt,
        // Picking a gate uses the app too, and that is not always written on the session.
        lastUsedAt: sql`greatest(${sessions.updatedAt}, ${gateDuties.createdAt})`.mapWith(
          sessions.updatedAt,
        ),
      })
      .from(gateDuties)
      .innerJoin(guardAssignments, eq(guardAssignments.id, gateDuties.assignmentId))
      .innerJoin(sessions, eq(sessions.id, gateDuties.sessionId))
      // A session that ran out is deleted when it is used again, which may be never.
      .where(data.owns(gateDuties, gt(sessions.expiresAt, sql`now()`)))
      .orderBy(guardAssignments.membershipId, desc(gateDuties.createdAt), desc(gateDuties.id))
  );
}

/** The guards of this HOA or estate, by name. */
function guardsOf(data: OwnerData): Promise<Guard[]> {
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
