import { Inject, Injectable } from '@nestjs/common';
import { and, eq, type SQL, sql } from 'drizzle-orm';
import type { AnyPgColumn, PgTable } from 'drizzle-orm/pg-core';
import { DATABASE, type Database } from '../database/database.js';
import { ForbiddenError, NotFoundError } from '../errors/app-errors.js';
import type { Caller } from './caller.js';

/** A database transaction, as Drizzle hands it to `db.transaction`. */
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

/** The HOA or the estate that rows belong to, as the two columns that say so. */
export type Owner =
  | { readonly hoaId: number; readonly estateId: null }
  | { readonly hoaId: null; readonly estateId: number };

/** A table whose rows each belong to one HOA. */
export type HoaOwnedTable = PgTable & { readonly id: AnyPgColumn; readonly hoaId: AnyPgColumn };

/** A table whose rows each belong to one HOA or to one estate. */
export type OwnedTable = HoaOwnedTable & { readonly estateId: AnyPgColumn };

/** What `HoaData` and `EstateData` share. */
abstract class RowsOf<Table extends PgTable & { readonly id: AnyPgColumn }> {
  constructor(
    /** For queries the helpers below do not cover, such as joins and paged lists. */
    readonly tx: Transaction,
    /** Spread it into every row that is added to an `OwnedTable`. */
    readonly owner: Owner,
  ) {}

  /** The condition that keeps a query with this owner. Put it in every hand-written `where`. */
  abstract owns(table: Table, ...also: (SQL | undefined)[]): SQL;

  /** The row with this id, or nothing if this owner has no such row. */
  async find<T extends Table>(table: T, id: number): Promise<T['$inferSelect'] | undefined> {
    // Drizzle cannot build a query from a table whose exact type it does not know yet.
    const source: PgTable = table;
    const [row] = await this.tx
      .select()
      .from(source)
      .where(this.owns(table, eq(table.id, id)))
      .limit(1);
    return row;
  }

  /** The row with this id. Throws `NotFoundError` if this owner has no such row. */
  async get<T extends Table>(table: T, id: number): Promise<T['$inferSelect']> {
    const row = await this.find(table, id);
    if (row === undefined) {
      throw new NotFoundError();
    }
    return row;
  }
}

/** Work that is the same for an HOA and for an estate, on tables that hold both. */
export type OwnerData = RowsOf<OwnedTable>;

/**
 * Everything one HOA's request may read or change (design Decision 2, DB-7).
 *
 * Two layers keep it inside the HOA. This class adds `hoa_id = <this HOA>` to
 * every lookup it makes. Underneath, the database's row security hides every
 * other HOA's rows from this transaction, so a hand-written query that forgets
 * the filter still cannot see or change them.
 */
export class HoaData extends RowsOf<HoaOwnedTable> {
  constructor(
    tx: Transaction,
    readonly hoaId: number,
  ) {
    super(tx, { hoaId, estateId: null });
  }

  owns(table: HoaOwnedTable, ...also: (SQL | undefined)[]): SQL {
    return and(eq(table.hoaId, this.hoaId), ...also) ?? eq(table.hoaId, this.hoaId);
  }
}

/** The same two layers for an estate (add-gate-pass, Decision 3). None of any HOA's rows exist here. */
export class EstateData extends RowsOf<OwnedTable> {
  constructor(
    tx: Transaction,
    readonly estateId: number,
  ) {
    super(tx, { hoaId: null, estateId });
  }

  owns(table: OwnedTable, ...also: (SQL | undefined)[]): SQL {
    return and(eq(table.estateId, this.estateId), ...also) ?? eq(table.estateId, this.estateId);
  }
}

/**
 * Opens the only doors to tables that HOAs and estates own. Outside them, row security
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
   * pending or removed account never reaches HOA data. An estate's admin or
   * guard has none either.
   */
  runFor<T>(caller: Caller, work: (data: HoaData) => Promise<T>): Promise<T> {
    if (caller.membership === undefined) {
      return Promise.reject(new ForbiddenError());
    }
    return runInHoa(this.db, caller.membership.hoaId, work);
  }

  /** One transaction in which only this estate's rows exist, and no HOA's. */
  runInEstate<T>(estateId: number, work: (data: EstateData) => Promise<T>): Promise<T> {
    return runInEstate(this.db, estateId, work);
  }

  /** `run` for an HOA or `runInEstate` for an estate, for work that is the same for both. */
  runAs<T>(owner: Owner, work: (data: OwnerData) => Promise<T>): Promise<T> {
    return owner.hoaId === null
      ? this.runInEstate(owner.estateId, work)
      : this.run(owner.hoaId, work);
  }

  /** `runAs` for the HOA or the estate the signed-in caller belongs to. */
  runForOwner<T>(caller: Caller, work: (data: OwnerData) => Promise<T>): Promise<T> {
    return caller.estateMembership === undefined
      ? this.runFor(caller, work)
      : this.runInEstate(caller.estateMembership.estateId, work);
  }

  /**
   * One transaction that can see every HOA. Only for work that is not about
   * one HOA: finding which HOA a signed-in account belongs to, a join or
   * invite link that arrives before anyone is signed in, Product Owner work,
   * scheduled jobs picking the HOAs to visit, and a guard's scan, where a
   * gate of an estate serves many HOAs. Never
   * for any other request made by an HOA Admin, a member or a guard.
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
  return runNamed(db, 'app.hoa_id', hoaId, (tx) => work(new HoaData(tx, hoaId)));
}

/** `HoaScope.runInEstate` for code that has no injector. */
export function runInEstate<T>(
  db: Database,
  estateId: number,
  work: (data: EstateData) => Promise<T>,
): Promise<T> {
  return runNamed(db, 'app.estate_id', estateId, (tx) => work(new EstateData(tx, estateId)));
}

/**
 * A step of `HoaScope.run` that has to know of every HOA: whether the person
 * it removes or erases has a place in another one (add-second-hoa, Decisions 9
 * and 10). The rest of that transaction sees its own HOA only, as before.
 */
export async function acrossHoasWithin<T>(
  tx: Transaction,
  work: (tx: Transaction) => Promise<T>,
): Promise<T> {
  await tx.execute(sql`SELECT set_config('app.all_hoas', 'on', true)`);
  const result = await work(tx);
  // Not in a `finally`: after an error the transaction is rolled back, and the setting with it.
  await tx.execute(sql`SELECT set_config('app.all_hoas', '', true)`);
  return result;
}

function runNamed<T>(
  db: Database,
  setting: 'app.hoa_id' | 'app.estate_id',
  id: number,
  work: (tx: Transaction) => Promise<T>,
): Promise<T> {
  if (!Number.isSafeInteger(id) || id <= 0) {
    // Rejected, not thrown, so every failure of this function arrives the same way.
    return Promise.reject(
      new TypeError(
        `An ${setting === 'app.hoa_id' ? 'HOA' : 'estate'} id is a positive whole number.`,
      ),
    );
  }
  return db.transaction(async (tx) => {
    // The third argument limits the setting to this transaction.
    await tx.execute(sql`SELECT set_config(${setting}, ${String(id)}, true)`);
    return work(tx);
  });
}

/** `HoaScope.runAcrossHoas` for code that has no injector, such as the seed and tests. */
export function runAcrossHoas<T>(db: Database, work: (tx: Transaction) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('app.all_hoas', 'on', true)`);
    return work(tx);
  });
}
