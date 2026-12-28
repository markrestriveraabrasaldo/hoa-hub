import { Inject, Injectable } from '@nestjs/common';
import { and, eq, type SQL, sql } from 'drizzle-orm';
import type { AnyPgColumn, PgTable } from 'drizzle-orm/pg-core';
import { DATABASE, type Database } from '../database/database.js';
import { ForbiddenError, NotFoundError } from '../errors/app-errors.js';
import type { Caller } from './caller.js';

/** A database transaction, as Drizzle hands it to `db.transaction`. */
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

/** A table whose rows each belong to one HOA. */
export type HoaOwnedTable = PgTable & { readonly id: AnyPgColumn; readonly hoaId: AnyPgColumn };

/**
 * Everything one HOA's request may read or change (design Decision 2, DB-7).
 *
 * Two layers keep it inside the HOA. This class adds `hoa_id = <this HOA>` to
 * every lookup it makes. Underneath, the database's row security hides every
 * other HOA's rows from this transaction, so a hand-written query that forgets
 * the filter still cannot see or change them.
 */
export class HoaData {
  constructor(
    /** For queries the helpers below do not cover, such as joins and paged lists. */
    readonly tx: Transaction,
    readonly hoaId: number,
  ) {}

  /** The condition that keeps a query in this HOA. Put it in every hand-written `where`. */
  owns(table: HoaOwnedTable, ...also: (SQL | undefined)[]): SQL {
    return and(eq(table.hoaId, this.hoaId), ...also) ?? eq(table.hoaId, this.hoaId);
  }

  /** The row with this id, or nothing if this HOA has no such row. */
  async find<T extends HoaOwnedTable>(
    table: T,
    id: number,
  ): Promise<T['$inferSelect'] | undefined> {
    // Drizzle cannot build a query from a table whose exact type it does not know yet.
    const source: HoaOwnedTable = table;
    const [row] = await this.tx
      .select()
      .from(source)
      .where(this.owns(table, eq(table.id, id)))
      .limit(1);
    return row;
  }

  /** The row with this id. Throws `NotFoundError` if this HOA has no such row. */
  async get<T extends HoaOwnedTable>(table: T, id: number): Promise<T['$inferSelect']> {
    const row = await this.find(table, id);
    if (row === undefined) {
      throw new NotFoundError();
    }
    return row;
  }
}

/**
 * Opens the only two doors to HOA-owned tables. Outside them, row security
 * shows no rows at all and refuses every write.
 */
@Injectable()
export class HoaScope {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  /** One transaction in which only this HOA's rows exist. */
  run<T>(hoaId: number, work: (data: HoaData) => Promise<T>): Promise<T> {
    return runInHoa(this.db, hoaId, work);
  }

  /**
   * `run` for the HOA the signed-in caller belongs to, which is how a request
   * handler opens its scope. Refuses a caller with no active membership, so a
   * pending, removed or locked account never reaches HOA data.
   */
  runFor<T>(caller: Caller, work: (data: HoaData) => Promise<T>): Promise<T> {
    if (caller.locked || caller.membership === undefined) {
      return Promise.reject(new ForbiddenError());
    }
    return runInHoa(this.db, caller.membership.hoaId, work);
  }

  /**
   * One transaction that can see every HOA. Only for work that is not about
   * one HOA: finding which HOA a signed-in account belongs to, a join or
   * invite link that arrives before anyone is signed in, Product Owner work,
   * and scheduled jobs picking the HOAs to visit. Never for a request made by
   * an HOA Admin, a member or a guard.
   */
  runAcrossHoas<T>(work: (tx: Transaction) => Promise<T>): Promise<T> {
    return runAcrossHoas(this.db, work);
  }
}

/** `HoaScope.run` for code that has no injector, such as tests. */
export function runInHoa<T>(
  db: Database,
  hoaId: number,
  work: (data: HoaData) => Promise<T>,
): Promise<T> {
  if (!Number.isSafeInteger(hoaId) || hoaId <= 0) {
    // Rejected, not thrown, so every failure of this function arrives the same way.
    return Promise.reject(new TypeError('An HOA id is a positive whole number.'));
  }
  return db.transaction(async (tx) => {
    // The third argument limits the setting to this transaction.
    await tx.execute(sql`SELECT set_config('app.hoa_id', ${String(hoaId)}, true)`);
    return work(new HoaData(tx, hoaId));
  });
}

/** `HoaScope.runAcrossHoas` for code that has no injector, such as the seed and tests. */
export function runAcrossHoas<T>(db: Database, work: (tx: Transaction) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('app.all_hoas', 'on', true)`);
    return work(tx);
  });
}
