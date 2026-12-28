import { Injectable } from '@nestjs/common';
import { and, eq, type SQL, sql } from 'drizzle-orm';
import { InvalidInputError, NotFoundError } from '../errors/app-errors.js';
import { HoaHasNoLotsError, LotInUseError } from './auth-errors.js';
import type { Page, PageInput } from './auth-input.js';
import { lots } from './auth.schema.js';
import type { Caller } from './caller.js';
import { type HoaData, HoaScope } from './hoa-scope.js';

export interface LotView {
  readonly id: number;
  readonly name: string;
}

export interface LotSearch extends PageInput {
  /** Empty for every lot. */
  readonly search: string;
}

/** An HOA's list of lots (membership spec, "Lot list"). */
@Injectable()
export class LotsService {
  constructor(private readonly scope: HoaScope) {}

  search(caller: Caller, query: LotSearch): Promise<Page<LotView>> {
    return this.scope.runFor(caller, (data) => searchLots(data, query));
  }

  add(caller: Caller, name: string): Promise<LotView> {
    return this.scope.runFor(caller, async ({ tx, hoaId }) => {
      const [lot] = await tx
        .insert(lots)
        .values({ hoaId, name })
        .onConflictDoNothing({ target: [lots.hoaId, lots.name] })
        .returning({ id: lots.id, name: lots.name });
      if (lot === undefined) {
        throw nameTaken();
      }
      return lot;
    });
  }

  async rename(caller: Caller, lotId: number, name: string): Promise<void> {
    try {
      await this.scope.runFor(caller, async (data) => {
        const renamed = await data.tx
          .update(lots)
          .set({ name })
          .where(data.owns(lots, eq(lots.id, lotId)))
          .returning({ id: lots.id });
        if (renamed.length === 0) {
          throw new NotFoundError();
        }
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

/** One page of the HOA's lots whose name holds the search text, in the order a person would list them. */
export async function searchLots(
  data: HoaData,
  { search, page, pageSize }: LotSearch,
): Promise<Page<LotView>> {
  const matching = data.owns(lots, nameContains(search));
  const items = await data.tx
    .select({ id: lots.id, name: lots.name })
    .from(lots)
    .where(matching)
    // `natural_order` puts Lot 2 before Lot 14.
    .orderBy(sql`${lots.name} COLLATE natural_order`, lots.id)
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

const UNIQUE_VIOLATION = '23505';
const FOREIGN_KEY_VIOLATION = '23503';

/** PostgreSQL's code for what went wrong. Drizzle wraps the original error. */
function postgresCode(error: unknown): unknown {
  const cause = error instanceof Error ? error.cause : undefined;
  return cause instanceof Error && 'code' in cause ? cause.code : undefined;
}
