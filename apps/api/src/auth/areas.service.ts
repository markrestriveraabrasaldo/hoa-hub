import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, inArray, isNull, or, type SQL, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import {
  FOREIGN_KEY_VIOLATION,
  postgresCode,
  UNIQUE_VIOLATION,
} from '../database/postgres-error.js';
import { InvalidInputError, NotFoundError } from '../errors/app-errors.js';
import { AREA_AUDIT_ACTIONS, type AreaAuditAction } from './audit.js';
import { AreaOwnedError, InUseError } from './auth-errors.js';
import type { Page, PageInput } from './auth-input.js';
import {
  accounts,
  areas,
  auditEntries,
  estates,
  hoaAreas,
  hoas,
  invites,
  lots,
  memberships,
} from './auth.schema.js';
import { InvitesService, type OpenInvite, openInviteColumns } from './invites.service.js';
import type { Caller } from './caller.js';
import { HoaData, HoaScope, type OwnerData, type Transaction } from './hoa-scope.js';

/** An id with the name to show for it. */
export interface Named {
  readonly id: number;
  readonly name: string;
}

export interface EstateView extends Named {
  readonly villageCount: number;
  readonly adminCount: number;
  /** Open admin invites that a Product Owner sent. The estate's own invites are not shown. */
  readonly adminInvites: readonly OpenInvite[];
}

export interface PhaseView extends Named {
  /** The HOA linked to this phase alone. Empty when an HOA owns the whole village. */
  readonly hoa: Named | null;
}

export interface VillageView extends Named {
  readonly estate: Named | null;
  /** The HOA that owns the village, and so every phase in it. */
  readonly hoa: Named | null;
  readonly phases: readonly PhaseView[];
}

/** A village or a phase, by the name that tells it apart: `WC Village 3, Phase 3A`. */
export interface AreaView extends Named {
  readonly estateName: string | null;
}

/** An area a gate can cover, with the parts of its name. */
export interface OwnedArea extends Named {
  readonly shortName: string;
  /** The village of a phase. Empty for a village. */
  readonly villageName: string | null;
}

export interface AreaSearch extends PageInput {
  /** Empty for every area. */
  readonly search: string;
}

const villages = alias(areas, 'villages');
const phases = alias(areas, 'phases');

/** Needs the join with `VILLAGE_ABOVE`. */
export const areaName = sql<string>`concat_ws(', ', ${villages.name}, ${areas.name})`;
/** The village of a phase, for a `leftJoin(villages, …)`. A village has none. */
const VILLAGE_ABOVE = eq(villages.id, areas.parentId);
const ESTATE_OF_EITHER = or(eq(estates.id, areas.estateId), eq(estates.id, villages.estateId));

const HAS_PHASES = sql<boolean>`EXISTS (SELECT 1 FROM ${areas} AS "phases" WHERE ${phases.parentId} = ${areas.id})`;

/** Estates, villages and phases, and which HOA owns which (add-gate-pass, Decision 1). For Product Owners. */
@Injectable()
export class AreasService {
  constructor(
    private readonly scope: HoaScope,
    private readonly invitesService: InvitesService,
  ) {}

  createEstate(caller: Caller, name: string): Promise<Named> {
    return this.create(caller, 'estate', name, async (tx) => {
      const [estate] = await tx.insert(estates).values({ name }).returning({ id: estates.id });
      return { id: estate?.id, hoaId: null };
    });
  }

  createVillage(
    caller: Caller,
    { name, estateId }: { readonly name: string; readonly estateId: number | null },
  ): Promise<Named> {
    return this.create(caller, 'village', name, async (tx) => {
      if (estateId !== null && (await tx.$count(estates, eq(estates.id, estateId))) === 0) {
        throw new InvalidInputError([{ field: 'estateId', message: 'Pick an estate.' }]);
      }
      const [village] = await tx
        .insert(areas)
        .values({ kind: 'village', name, estateId })
        .returning({ id: areas.id });
      return { id: village?.id, hoaId: null };
    });
  }

  /** Lots that are in the village stay there until their HOA Admin picks a phase for them. */
  createPhase(caller: Caller, villageId: number, name: string): Promise<Named> {
    return this.create(caller, 'phase', name, async (tx) => {
      const village = await lockVillage(tx, villageId);
      if (village.id !== villageId) {
        throw new NotFoundError();
      }
      const [phase] = await tx
        .insert(areas)
        .values({ kind: 'phase', name, parentId: villageId })
        .returning({ id: areas.id });
      const [owner] = await tx
        .select({ hoaId: hoaAreas.hoaId })
        .from(hoaAreas)
        .where(eq(hoaAreas.areaId, villageId));
      return { id: phase?.id, hoaId: owner?.hoaId ?? null };
    });
  }

  /** Every estate, by name. */
  listEstates({ page, pageSize }: PageInput): Promise<Page<EstateView>> {
    return this.scope.runAcrossHoas(async (tx) => {
      const items = await tx
        .select({
          id: estates.id,
          name: estates.name,
          villageCount: tx.$count(areas, eq(areas.estateId, estates.id)),
          adminCount: tx.$count(
            memberships,
            and(
              eq(memberships.estateId, estates.id),
              eq(memberships.role, 'estate_admin'),
              eq(memberships.status, 'active'),
            ),
          ),
        })
        .from(estates)
        .orderBy(inOrder(estates.name), asc(estates.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize);
      const open = await tx
        .select({ estateId: invites.estateId, ...openInviteColumns })
        .from(invites)
        .innerJoin(accounts, eq(accounts.id, invites.invitedByAccountId))
        .where(
          and(
            inArray(
              invites.estateId,
              items.map(({ id }) => id),
            ),
            eq(invites.role, 'estate_admin'),
            isNull(invites.acceptedAt),
            eq(accounts.isProductOwner, true),
          ),
        )
        .orderBy(desc(invites.createdAt), desc(invites.id));
      return {
        items: items.map((estate) => ({
          ...estate,
          adminInvites: open
            .filter(({ estateId }) => estateId === estate.id)
            .map(({ estateId: _estateId, ...invite }) => invite),
        })),
        total: await tx.$count(estates),
      };
    });
  }

  /** Invites an admin to an estate, or sends an open invite again. */
  async inviteEstateAdmin(caller: Caller, estateId: number, email: string): Promise<void> {
    const invite = await this.scope.runInEstate(estateId, async (data) => {
      if ((await data.tx.$count(estates, eq(estates.id, estateId))) === 0) {
        throw new NotFoundError();
      }
      return this.invitesService.prepare(data, { email, role: 'estate_admin' }, caller.accountId);
    });
    await this.invitesService.deliver(invite);
  }

  /** Every village with its phases: estate by estate, and then the villages with no estate. */
  listVillages({ page, pageSize }: PageInput): Promise<Page<VillageView>> {
    return this.scope.runAcrossHoas(async (tx) => {
      const isVillage = eq(areas.kind, 'village');
      const found = await tx
        .select({
          id: areas.id,
          name: areas.name,
          estate: { id: estates.id, name: estates.name },
          hoa: { id: hoas.id, name: hoas.name },
        })
        .from(areas)
        .leftJoin(estates, eq(estates.id, areas.estateId))
        .leftJoin(hoaAreas, eq(hoaAreas.areaId, areas.id))
        .leftJoin(hoas, eq(hoas.id, hoaAreas.hoaId))
        .where(isVillage)
        .orderBy(
          sql`${estates.name} COLLATE natural_order NULLS LAST`,
          inOrder(areas.name),
          asc(areas.id),
        )
        .limit(pageSize)
        .offset((page - 1) * pageSize);
      const inside =
        found.length === 0
          ? []
          : await tx
              .select({
                id: areas.id,
                name: areas.name,
                villageId: areas.parentId,
                hoa: { id: hoas.id, name: hoas.name },
              })
              .from(areas)
              .leftJoin(hoaAreas, eq(hoaAreas.areaId, areas.id))
              .leftJoin(hoas, eq(hoas.id, hoaAreas.hoaId))
              .where(
                inArray(
                  areas.parentId,
                  found.map(({ id }) => id),
                ),
              )
              .orderBy(inOrder(areas.name), asc(areas.id));
      return {
        items: found.map((village) => ({
          ...village,
          phases: inside
            .filter(({ villageId }) => villageId === village.id)
            .map(({ id, name, hoa }) => ({ id, name, hoa })),
        })),
        total: await tx.$count(areas, isVillage),
      };
    });
  }

  /** The villages and phases an HOA can still be linked to. */
  searchFree({ search, page, pageSize }: AreaSearch): Promise<Page<AreaView>> {
    return this.scope.runAcrossHoas(async (tx) => {
      const words = search.split(/\s+/).filter((word) => word !== '');
      const shownName = sql`concat_ws(' ', ${estates.name}, ${villages.name}, ${areas.name})`;
      const matching = and(
        sql`NOT EXISTS (
          SELECT 1 FROM ${hoaAreas} LEFT JOIN ${areas} AS "phases" ON ${phases.id} = ${hoaAreas.areaId}
          WHERE ${hoaAreas.areaId} IN (${areas.id}, ${areas.parentId}) OR ${phases.parentId} = ${areas.id}
        )`,
        ...words.map((word) => sql`position(lower(${word}) in lower(${shownName})) > 0`),
      );
      const items = await tx
        .select({ id: areas.id, name: areaName, estateName: estates.name })
        .from(areas)
        .leftJoin(villages, VILLAGE_ABOVE)
        .leftJoin(estates, ESTATE_OF_EITHER)
        .where(matching)
        .orderBy(sql`${shownName} COLLATE natural_order`, asc(areas.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize);
      const [all] = await tx
        .select({ total: count() })
        .from(areas)
        .leftJoin(villages, VILLAGE_ABOVE)
        .leftJoin(estates, ESTATE_OF_EITHER)
        .where(matching);
      return { items, total: all?.total ?? 0 };
    });
  }

  /** Makes an HOA the owner of an area. */
  async link(caller: Caller, areaId: number, hoaId: number): Promise<void> {
    await this.scope.runAcrossHoas(async (tx) => {
      if ((await tx.$count(hoas, eq(hoas.id, hoaId))) === 0) {
        throw new InvalidInputError([{ field: 'hoaId', message: 'Pick an HOA from the list.' }]);
      }
      await linkArea(new HoaData(tx, hoaId), caller, areaId);
    });
  }

  /** The HOA no longer owns the area. Its lots there are in no area until the HOA has one for them again. */
  async unlink(caller: Caller, areaId: number): Promise<void> {
    await this.scope.runAcrossHoas(async (tx) => {
      await lockVillage(tx, areaId);
      const [removed] = await tx
        .delete(hoaAreas)
        .where(eq(hoaAreas.areaId, areaId))
        .returning({ hoaId: hoaAreas.hoaId });
      if (removed === undefined) {
        throw new NotFoundError();
      }
      const insideIt = tx
        .select({ id: areas.id })
        .from(areas)
        .where(or(eq(areas.id, areaId), eq(areas.parentId, areaId)));
      await tx
        .update(lots)
        .set({ areaId: null })
        .where(and(eq(lots.hoaId, removed.hoaId), inArray(lots.areaId, insideIt)));
      await record(tx, caller, AREA_AUDIT_ACTIONS.unlinked, {
        hoaId: removed.hoaId,
        id: areaId,
        name: await nameOf(tx, areaId),
      });
    });
  }

  /**
   * Deletes an estate that has nothing in it. Its open invites stop working.
   * The database refuses it while a village, a gate or a person points at it.
   */
  async deleteEstate(caller: Caller, estateId: number): Promise<void> {
    await unlessInUse('estate', () =>
      this.scope.runAcrossHoas(async (tx) => {
        await tx.delete(invites).where(eq(invites.estateId, estateId));
        const [estate] = await tx
          .delete(estates)
          .where(eq(estates.id, estateId))
          .returning({ name: estates.name });
        if (estate === undefined) {
          throw new NotFoundError();
        }
        await record(tx, caller, AREA_AUDIT_ACTIONS.estateDeleted, {
          hoaId: null,
          id: estateId,
          name: estate.name,
        });
      }),
    );
  }

  /** Deletes a village or a phase that belongs to no HOA and has no phases, lots or gates. */
  async deleteArea(caller: Caller, areaId: number): Promise<void> {
    await this.scope.runAcrossHoas(async (tx) => {
      // A link in the same village waits here, or this waits for it.
      const village = await lockVillage(tx, areaId);
      const kind = village.id === areaId ? 'village' : 'phase';
      if ((await tx.$count(hoaAreas, inArray(hoaAreas.areaId, [areaId, village.id]))) > 0) {
        throw new InUseError(kind);
      }
      const name = await nameOf(tx, areaId);
      await unlessInUse(kind, () => tx.delete(areas).where(eq(areas.id, areaId)));
      await record(tx, caller, AREA_AUDIT_ACTIONS[`${kind}Deleted`], {
        hoaId: null,
        id: areaId,
        name,
      });
    });
  }

  private async create(
    caller: Caller,
    kind: 'estate' | 'village' | 'phase',
    name: string,
    insert: (tx: Transaction) => Promise<{ id: number | undefined; hoaId: number | null }>,
  ): Promise<Named> {
    try {
      return await this.scope.runAcrossHoas(async (tx) => {
        const { id, hoaId } = await insert(tx);
        if (id === undefined) {
          throw new Error(`The database did not return the new ${kind}.`);
        }
        await record(tx, caller, AREA_AUDIT_ACTIONS[`${kind}Created`], {
          hoaId,
          id,
          name: kind === 'phase' ? await nameOf(tx, id) : name,
        });
        return { id, name };
      });
    } catch (error) {
      throw postgresCode(error) === UNIQUE_VIOLATION
        ? new InvalidInputError([{ field: 'name', message: TAKEN[kind] }])
        : error;
    }
  }
}

/** Turns the database's refusal to delete what other rows point at into words. */
export async function unlessInUse<T>(
  what: ConstructorParameters<typeof InUseError>[0],
  work: () => Promise<T>,
): Promise<T> {
  try {
    return await work();
  } catch (error) {
    throw postgresCode(error) === FOREIGN_KEY_VIOLATION ? new InUseError(what) : error;
  }
}

const TAKEN = {
  estate: 'There is already an estate with this name.',
  village: 'This estate already has a village with this name.',
  phase: 'This village already has a phase with this name.',
} as const;

/**
 * Makes this HOA the owner of an area. Refuses an area that already belongs to
 * an HOA, whether by itself, through its village, or through one of its phases.
 * `data` must be in a transaction across all HOAs: the owner may be another one.
 */
export async function linkArea(data: HoaData, caller: Caller, areaId: number): Promise<void> {
  const { tx, hoaId } = data;
  // Two links in one village queue here, so the second sees what the first did.
  const village = await lockVillage(tx, areaId);
  const sameGround =
    village.id === areaId
      ? or(eq(areas.id, areaId), eq(areas.parentId, areaId))
      : inArray(areas.id, [areaId, village.id]);
  const [owned] = await tx
    .select({ id: hoaAreas.id })
    .from(hoaAreas)
    .innerJoin(areas, eq(areas.id, hoaAreas.areaId))
    .where(sameGround)
    .limit(1);
  if (owned !== undefined) {
    throw new AreaOwnedError();
  }
  await tx.insert(hoaAreas).values({ hoaId, areaId });

  // With only one place they can be, the lots that are nowhere yet are there.
  const [place, another] = await placesForLots(data);
  if (place !== undefined && another === undefined) {
    await tx
      .update(lots)
      .set({ areaId: place.id })
      .where(data.owns(lots, isNull(lots.areaId)));
  }
  await record(tx, caller, AREA_AUDIT_ACTIONS.linked, {
    hoaId,
    id: areaId,
    name: await nameOf(tx, areaId),
  });
}

/**
 * Where this HOA's lots can be: the phases it owns, the phases of the villages
 * it owns, and the villages it owns that have no phases. They stay the HOA's
 * until the transaction ends.
 */
export async function placesForLots(data: HoaData): Promise<Named[]> {
  const places = await selectOwned(data, sql`NOT ${HAS_PHASES}`);
  return places.map(({ id, name }) => ({ id, name }));
}

/**
 * What a gate can cover. For an HOA, everything it owns: the areas it is linked
 * to, and every phase of the villages among them. They stay the HOA's until the
 * transaction ends. For an estate, its villages and their phases.
 */
export function coverableAreas({ tx, owner }: OwnerData): Promise<OwnedArea[]> {
  if (owner.hoaId !== null) {
    return selectOwned(new HoaData(tx, owner.hoaId));
  }
  return tx
    .select(ownedColumns)
    .from(areas)
    .leftJoin(villages, VILLAGE_ABOVE)
    .where(or(eq(areas.estateId, owner.estateId), eq(villages.estateId, owner.estateId)))
    .orderBy(inOrder(areaName), asc(areas.id));
}

const ownedColumns = {
  id: areas.id,
  name: areaName,
  shortName: areas.name,
  villageName: villages.name,
};

function selectOwned(data: HoaData, only?: SQL): Promise<OwnedArea[]> {
  return data.tx
    .select(ownedColumns)
    .from(hoaAreas)
    .innerJoin(areas, or(eq(areas.id, hoaAreas.areaId), eq(areas.parentId, hoaAreas.areaId)))
    .leftJoin(villages, VILLAGE_ABOVE)
    .where(data.owns(hoaAreas, only))
    .orderBy(inOrder(areaName), asc(areas.id))
    .for('share', { of: hoaAreas });
}

/** The areas linked to this HOA, by name. */
export function areasOf({ tx, hoaId }: HoaData): Promise<AreaView[]> {
  return tx
    .select({ id: areas.id, name: areaName, estateName: estates.name })
    .from(hoaAreas)
    .innerJoin(areas, eq(areas.id, hoaAreas.areaId))
    .leftJoin(villages, VILLAGE_ABOVE)
    .leftJoin(estates, ESTATE_OF_EITHER)
    .where(eq(hoaAreas.hoaId, hoaId))
    .orderBy(inOrder(areaName), asc(areas.id));
}

/** The names of the estates that each of these HOAs has an area in. */
export async function estatesOf(
  tx: Transaction,
  hoaIds: readonly number[],
): Promise<ReadonlyMap<number, readonly string[]>> {
  const found = await tx
    .selectDistinct({ hoaId: hoaAreas.hoaId, name: estates.name })
    .from(hoaAreas)
    .innerJoin(areas, eq(areas.id, hoaAreas.areaId))
    .leftJoin(villages, VILLAGE_ABOVE)
    .innerJoin(estates, ESTATE_OF_EITHER)
    .where(inArray(hoaAreas.hoaId, [...hoaIds]))
    .orderBy(asc(estates.name));
  const names = new Map<number, string[]>();
  for (const { hoaId, name } of found) {
    names.set(hoaId, [...(names.get(hoaId) ?? []), name]);
  }
  return names;
}

/** Holds the village of an area, or the village itself, until the transaction ends. */
async function lockVillage(tx: Transaction, areaId: number): Promise<{ id: number }> {
  const [area] = await tx
    .select({ villageId: sql<number>`coalesce(${areas.parentId}, ${areas.id})`.mapWith(Number) })
    .from(areas)
    .where(eq(areas.id, areaId));
  if (area === undefined) {
    throw new NotFoundError();
  }
  await tx
    .select({ id: areas.id })
    .from(areas)
    .where(eq(areas.id, area.villageId))
    .for('no key update');
  return { id: area.villageId };
}

async function nameOf(tx: Transaction, areaId: number): Promise<string> {
  const [area] = await tx
    .select({ name: areaName })
    .from(areas)
    .leftJoin(villages, VILLAGE_ABOVE)
    .where(eq(areas.id, areaId));
  return area?.name ?? '';
}

async function record(
  tx: Transaction,
  caller: Caller,
  action: AreaAuditAction,
  target: { readonly hoaId: number | null; readonly id: number; readonly name: string },
): Promise<void> {
  await tx.insert(auditEntries).values({
    // Nothing owns an estate or a new village, so those entries belong to no HOA.
    hoaId: target.hoaId,
    actorAccountId: caller.accountId,
    action,
    targetType: action.startsWith('estate') ? 'estate' : 'area',
    targetId: target.id,
    // The name as it was then, so the trail reads the same later.
    details: { area: target.name },
  });
}

/** Phase 2 before Phase 14. */
function inOrder(name: SQL | typeof areas.name | typeof estates.name): SQL {
  return sql`${name} COLLATE natural_order`;
}
