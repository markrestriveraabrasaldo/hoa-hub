import { Injectable } from '@nestjs/common';
import { and, eq, inArray, type SQL, sql } from 'drizzle-orm';
import {
  FOREIGN_KEY_VIOLATION,
  postgresCode,
  UNIQUE_VIOLATION,
} from '../database/postgres-error.js';
import { InvalidInputError, NotFoundError } from '../errors/app-errors.js';
import { type Named, placesForLots } from './areas.service.js';
import { HoaHasNoLotsError, LotInUseError } from './auth-errors.js';
import type { Page, PageInput } from './auth-input.js';
import { lots } from './auth.schema.js';
import type { Caller } from './caller.js';
import { type HoaData, HoaScope } from './hoa-scope.js';

export interface LotView {
  readonly id: number;
  readonly name: string;
}

/** A lot as an HOA Admin sees it. */
export interface AdminLotView extends LotView {
  /** The village or phase it is in. Empty for a lot that still needs one. */
  readonly area: Named | null;
}

export interface LotInput {
  readonly name: string;
  readonly areaId?: number | undefined;
}

export interface LotSearch extends PageInput {
  /** Empty for every lot. */
  readonly search: string;
}

/** An HOA's list of lots (membership spec, "Lot list"). */
@Injectable()
export class LotsService {
  constructor(private readonly scope: HoaScope) {}

  search(caller: Caller, query: LotSearch): Promise<Page<AdminLotView>> {
    return this.scope.runFor(caller, async (data) => {
      const inOrder = await placesForLots(data);
      const { items, total } = await searchLots(data, query, ...byPlace(inOrder));
      const places = new Map(inOrder.map((place) => [place.id, place]));
      const areaIds = await areaIdsOf(data, items);
      return {
        items: items.map((lot) => ({
          ...lot,
          // A lot still in a village that has phases by now needs one of them.
          area: places.get(areaIds.get(lot.id) ?? 0) ?? null,
        })),
        total,
      };
    });
  }

  /** The villages and phases this HOA can put its lots in. */
  areas(caller: Caller, { page, pageSize }: PageInput): Promise<Page<Named>> {
    return this.scope.runFor(caller, async (data) => {
      const places = await placesForLots(data);
      return { items: places.slice((page - 1) * pageSize, page * pageSize), total: places.length };
    });
  }

  add(caller: Caller, { name, areaId }: LotInput): Promise<AdminLotView> {
    return this.scope.runFor(caller, async (data) => {
      const { tx, hoaId } = data;
      const area = await placeFor(data, areaId);
      const [lot] = await tx
        .insert(lots)
        .values({ hoaId, name, areaId: area?.id ?? null })
        .onConflictDoNothing({ target: [lots.hoaId, lots.name] })
        .returning({ id: lots.id, name: lots.name });
      if (lot === undefined) {
        throw nameTaken();
      }
      return { ...lot, area };
    });
  }

  /** Gives a lot this name, and moves it to this village or phase. */
  async change(caller: Caller, lotId: number, { name, areaId }: LotInput): Promise<void> {
    try {
      await this.scope.runFor(caller, async (data) => {
        const lot = await data.get(lots, lotId);
        const area = await placeFor(data, areaId, lot.areaId);
        await data.tx
          .update(lots)
          .set({ name, areaId: area?.id ?? null })
          .where(data.owns(lots, eq(lots.id, lotId)));
      });
    } catch (error) {
      throw postgresCode(error) === UNIQUE_VIOLATION ? nameTaken() : error;
    }
  }

  /** Takes a lot off the list. A lot that anyone belongs to, or ever did, stays. */
  async remove(caller: Caller, lotId: number): Promise<void> {
    try {
      await this.scope.runFor(caller, async (data) => {
        const removed = await data.tx
          .delete(lots)
          .where(data.owns(lots, eq(lots.id, lotId)))
          .returning({ id: lots.id });
        if (removed.length === 0) {
          throw new NotFoundError();
        }
      });
    } catch (error) {
      throw postgresCode(error) === FOREIGN_KEY_VIOLATION ? new LotInUseError() : error;
    }
  }
}

/**
 * The HOA's lots with these names, in this order. Those that are not on its
 * list yet are added to it, all in one place. Doing it again adds nothing.
 */
export async function lotsNamed(
  data: HoaData,
  { names, areaId }: { readonly names: readonly string[]; readonly areaId?: number | undefined },
): Promise<{ readonly found: readonly LotView[]; readonly added: readonly LotView[] }> {
  const columns = { id: lots.id, name: lots.name };
  const find = () =>
    data.tx
      .select(columns)
      .from(lots)
      .where(data.owns(lots, inArray(lots.name, [...names])));
  const inOrder = (some: readonly LotView[]) => {
    const byName = new Map(some.map((lot) => [lot.name, lot]));
    return names.flatMap((name) => byName.get(name) ?? []);
  };
  const before = await find();
  const hasNew = before.length < names.length;
  // One that was sent is always checked. It has to be sent only for new lots.
  const area = hasNew || areaId !== undefined ? await placeFor(data, areaId) : null;
  if (!hasNew) {
    return { found: inOrder(before), added: [] };
  }
  const added = await data.tx
    .insert(lots)
    .values(names.map((name) => ({ hoaId: data.hoaId, name, areaId: area?.id ?? null })))
    .onConflictDoNothing({ target: [lots.hoaId, lots.name] })
    .returning(columns);
  return { found: inOrder(await find()), added: inOrder(added) };
}

/**
 * The place for a lot being saved. Refuses an area this HOA does not own, and
 * a lot without a phase in a village that has them. An HOA with no area yet
 * can still make its list.
 */
async function placeFor(
  data: HoaData,
  asked: number | undefined,
  current: number | null = null,
): Promise<Named | null> {
  const places = await placesForLots(data);
  if (asked === undefined && places.length <= 1) {
    return places[0] ?? null;
  }
  const place = places.find(({ id }) => id === (asked ?? current));
  if (place === undefined) {
    throw new InvalidInputError([
      { field: 'areaId', message: 'Pick the village or phase this lot is in.' },
    ]);
  }
  return place;
}

async function areaIdsOf(
  data: HoaData,
  shown: readonly LotView[],
): Promise<ReadonlyMap<number, number | null>> {
  const found = await data.tx
    .select({ id: lots.id, areaId: lots.areaId })
    .from(lots)
    .where(
      data.owns(
        lots,
        inArray(
          lots.id,
          shown.map(({ id }) => id),
        ),
      ),
    );
  return new Map(found.map(({ id, areaId }) => [id, areaId]));
}

/**
 * Puts the lots of one village or phase together, in the order of `places`,
 * after the lots that still need one. With one place there is nothing to order.
 */
export function byPlace(places: readonly Named[]): SQL[] {
  if (places.length <= 1) {
    return [];
  }
  const ids = sql.join(
    places.map(({ id }) => sql`${id}::bigint`),
    sql`, `,
  );
  return [sql`array_position(ARRAY[${ids}], ${lots.areaId}) NULLS FIRST`];
}

/** One page of the HOA's lots whose name holds the search text, in the order a person would list them. */
export async function searchLots(
  data: HoaData,
  { search, page, pageSize }: LotSearch,
  /** What comes before the name in the order. */
  ...first: readonly SQL[]
): Promise<Page<LotView>> {
  const matching = data.owns(lots, nameContains(search));
  const items = await data.tx
    .select({ id: lots.id, name: lots.name })
    .from(lots)
    .where(matching)
    // `natural_order` puts Lot 2 before Lot 14.
    .orderBy(...first, sql`${lots.name} COLLATE natural_order`, lots.id)
    .limit(pageSize)
    .offset((page - 1) * pageSize);
  return { items, total: await data.tx.$count(lots, matching) };
}

/**
 * The lot a person signing up picked. Refuses an HOA with no lots, and a lot
 * that is not on this HOA's list, whether it is another HOA's or made up.
 */
export async function lotForSignUp(data: HoaData, lotId: number): Promise<LotView> {
  const lot = await data.find(lots, lotId);
  if (lot !== undefined) {
    return { id: lot.id, name: lot.name };
  }
  if (!(await hasLots(data))) {
    throw new HoaHasNoLotsError();
  }
  throw new InvalidInputError([{ field: 'lotId', message: 'Pick your lot from the list.' }]);
}

export async function hasLots(data: HoaData): Promise<boolean> {
  const [any] = await data.tx.select({ id: lots.id }).from(lots).where(data.owns(lots)).limit(1);
  return any !== undefined;
}

/** Matches a lot whose name holds every word of the search. */
export function nameContains(search: string): SQL | undefined {
  // Every word must be there, so "3 22" finds "Phase 3, Lot 22".
  const words = search.split(/\s+/).filter((word) => word !== '');
  return and(...words.map((word) => sql`position(lower(${word}) in lower(${lots.name})) > 0`));
}

function nameTaken(): InvalidInputError {
  return new InvalidInputError([
    { field: 'name', message: 'Your HOA already has a lot with this name.' },
  ]);
}
