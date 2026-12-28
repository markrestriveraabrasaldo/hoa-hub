import { Injectable } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import { accounts, lots, memberships, type Residency } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import { type HoaData, HoaScope } from '../auth/hoa-scope.js';
import { selectPeople } from '../auth/people.js';
import { NotFoundError } from '../errors/app-errors.js';
import { type DuesStatus, LotDuesService } from '../payments/lot-dues.service.js';
import type { Centavos } from '../payments/money.js';
import { mapLots, mapVersions } from './map.schema.js';

export interface DuesView {
  /** The lots on the published map. A shape whose lot was removed has no status and is left out. */
  readonly lots: readonly {
    /** The key of its shape on the map. */
    readonly key: string;
    readonly lotId: number;
    readonly status: DuesStatus;
  }[];
}

/** What an admin sees of a lot they tapped in the dues view. */
export interface LotPanel {
  readonly balance: Centavos;
  readonly currency: string;
  readonly members: readonly { readonly name: string; readonly residency: Residency | null }[];
}

/** Who owes what, on the map, for the HOA's own admins only (design Decision 7). */
@Injectable()
export class DuesViewService {
  constructor(
    private readonly scope: HoaScope,
    private readonly dues: LotDuesService,
  ) {}

  view(caller: Caller, hoaId: number): Promise<DuesView> {
    return this.runForOwnAdmin(caller, hoaId, async (data) => {
      const statuses = await this.dues.statuses(data);
      const statusOf = new Map(statuses.map(({ lotId, status }) => [lotId, status]));
      const drawn = await data.tx
        .select({ key: mapLots.key, lotId: mapLots.lotId })
        .from(mapLots)
        .innerJoin(mapVersions, eq(mapVersions.id, mapLots.versionId))
        .where(data.owns(mapLots, eq(mapVersions.status, 'published')))
        .orderBy(asc(mapLots.id));
      return {
        lots: drawn.flatMap(({ key, lotId }) => {
          const status = lotId === null ? undefined : statusOf.get(lotId);
          return lotId === null || status === undefined ? [] : [{ key, lotId, status }];
        }),
      };
    });
  }

  lot(caller: Caller, hoaId: number, lotId: number): Promise<LotPanel> {
    return this.runForOwnAdmin(caller, hoaId, async (data) => {
      await data.get(lots, lotId);
      const { balance, currency } = await this.dues.moneyOf(data, lotId);
      const people = await selectPeople(
        data,
        eq(memberships.lotId, lotId),
        eq(memberships.status, 'active'),
        eq(memberships.role, 'hoa_member'),
      ).orderBy(asc(accounts.name), asc(memberships.id));
      return {
        balance,
        currency,
        members: people.map(({ name, residency }) => ({ name, residency })),
      };
    });
  }

  /** To another HOA's admin, this HOA does not exist. Other roles do not get past the guard. */
  private runForOwnAdmin<T>(
    caller: Caller,
    hoaId: number,
    work: (data: HoaData) => Promise<T>,
  ): Promise<T> {
    const { membership } = caller;
    return membership?.hoaId === hoaId && membership.role === 'hoa_admin'
      ? this.scope.run(hoaId, work)
      : Promise.reject(new NotFoundError());
  }
}
