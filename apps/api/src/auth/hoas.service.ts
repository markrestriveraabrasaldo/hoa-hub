import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, isNull, sql } from 'drizzle-orm';
import { AppConfig } from '../config/app-config.js';
import { NotFoundError } from '../errors/app-errors.js';
import { AppLogger } from '../logging/app-logger.js';
import { HOA_DELETED } from './audit.js';
import { EmailCouldNotBeSentError } from './auth-errors.js';
import { type AreaView, areasOf, estatesOf, linkArea, unlessInUse } from './areas.service.js';
import type { Page, PageInput } from './auth-input.js';
import { accounts, auditEntries, hoaAreas, hoas, invites, memberships } from './auth.schema.js';
import type { Caller } from './caller.js';
import { featuresOn, type HoaFeature, savedFeatures } from './hoa-features.js';
import { HoaData, HoaScope, type Transaction } from './hoa-scope.js';
import { InvitesService, type OpenInvite, openInviteColumns } from './invites.service.js';
import { joinLink } from './join-links.service.js';

/** One HOA in the Product Owner's list. Counts only: no resident or admin is named. */
export interface HoaSummary {
  readonly id: number;
  readonly name: string;
  readonly createdAt: Date;
  readonly adminCount: number;
}

/** The same with the estates that its villages and phases are in, by name. */
export interface HoaInList extends HoaSummary {
  readonly estates: readonly string[];
}

export interface HoaSearch extends PageInput {
  /** Empty for every HOA. */
  readonly search: string;
}

export interface HoaDetails extends HoaSummary {
  readonly joinLink: string;
  /** What is on. */
  readonly features: readonly HoaFeature[];
  readonly areas: readonly AreaView[];
  /** Open admin invites that a Product Owner sent. The HOA's own invites are not shown. */
  readonly adminInvites: readonly OpenInvite[];
}

const summaryColumns = {
  id: hoas.id,
  name: hoas.name,
  createdAt: hoas.createdAt,
  // Needs the join with `ACTIVE_ADMIN` and a GROUP BY.
  adminCount: count(memberships.id),
};

const ACTIVE_ADMIN = and(
  eq(memberships.hoaId, hoas.id),
  eq(memberships.role, 'hoa_admin'),
  eq(memberships.status, 'active'),
);

/** Setting up HOAs, which only a Product Owner does (membership spec). */
@Injectable()
export class HoasService {
  constructor(
    private readonly scope: HoaScope,
    private readonly invitesService: InvitesService,
    private readonly config: AppConfig,
    private readonly logger: AppLogger,
  ) {}

  /**
   * Creates an HOA with its own join link and its first area, and invites its first admin. When
   * the email fails the HOA still exists, `emailSent` is false, and the
   * invite can be sent again from the HOA's page.
   */
  async create(
    caller: Caller,
    {
      name,
      adminEmail,
      areaId,
    }: { readonly name: string; readonly adminEmail: string; readonly areaId: number },
  ): Promise<{ id: number; emailSent: boolean }> {
    const { hoaId, invite, emailSent } = await this.scope.runAcrossHoas(async (tx) => {
      // A double click must not make two HOAs. Two requests for the same name
      // queue here, and the second finds what the first made.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${name}, 0))`);
      const existing = await findJustMade(tx, name, adminEmail);
      if (existing !== undefined) {
        return { ...existing, invite: undefined };
      }

      const [hoa] = await tx.insert(hoas).values({ name }).returning({ id: hoas.id });
      if (hoa === undefined) {
        throw new Error('The database did not return the new HOA.');
      }
      const data = new HoaData(tx, hoa.id);
      await linkArea(data, caller, areaId);
      const prepared = await this.invitesService.prepare(
        data,
        { email: adminEmail, role: 'hoa_admin' },
        caller.accountId,
      );
      return { hoaId: hoa.id, invite: prepared, emailSent: true };
    });
    if (invite === undefined) {
      return { id: hoaId, emailSent };
    }

    this.logger.event('hoa_created', { hoaId, accountId: caller.accountId });
    try {
      await this.invitesService.deliver(invite);
    } catch (error) {
      if (!(error instanceof EmailCouldNotBeSentError)) {
        throw error;
      }
      return { id: hoaId, emailSent: false };
    }
    return { id: hoaId, emailSent: true };
  }

  /** Every HOA whose name holds the search text, by name. */
  list({ search, page, pageSize }: HoaSearch): Promise<Page<HoaInList>> {
    return this.scope.runAcrossHoas(async (tx) => {
      const matching = sql`position(lower(${search}) in lower(${hoas.name})) > 0`;
      const items = await tx
        .select(summaryColumns)
        .from(hoas)
        .leftJoin(memberships, ACTIVE_ADMIN)
        .where(matching)
        .groupBy(hoas.id)
        .orderBy(sql`${hoas.name} COLLATE natural_order`, asc(hoas.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize);
      const estates = await estatesOf(
        tx,
        items.map(({ id }) => id),
      );
      return {
        items: items.map((hoa) => ({ ...hoa, estates: estates.get(hoa.id) ?? [] })),
        total: await tx.$count(hoas, matching),
      };
    });
  }

  get(hoaId: number): Promise<HoaDetails> {
    return this.scope.run(hoaId, async (data) => {
      const { tx } = data;
      const [hoa] = await tx
        .select({ ...summaryColumns, joinCode: hoas.joinCode, features: savedFeatures(hoas.id) })
        .from(hoas)
        .leftJoin(memberships, ACTIVE_ADMIN)
        .where(eq(hoas.id, hoaId))
        .groupBy(hoas.id);
      if (hoa === undefined) {
        throw new NotFoundError();
      }
      const adminInvites = await tx
        .select(openInviteColumns)
        .from(invites)
        .innerJoin(accounts, eq(accounts.id, invites.invitedByAccountId))
        .where(
          and(
            eq(invites.hoaId, hoaId),
            eq(invites.role, 'hoa_admin'),
            isNull(invites.acceptedAt),
            eq(accounts.isProductOwner, true),
          ),
        )
        .orderBy(desc(invites.createdAt), desc(invites.id))
        .limit(100);
      const { joinCode, features, ...summary } = hoa;
      return {
        ...summary,
        joinLink: joinLink(this.config.appUrl, joinCode),
        features: featuresOn(features),
        areas: await areasOf(data),
        adminInvites,
      };
    });
  }

  /**
   * Deletes an HOA that nobody ever joined. Its areas are free again, and its
   * open invites and join link stop working. The database refuses it while
   * anything else points at it: a person, a lot or a map.
   */
  async delete(caller: Caller, hoaId: number): Promise<void> {
    await unlessInUse('hoa', () =>
      this.scope.runAcrossHoas(async (tx) => {
        await tx.delete(invites).where(eq(invites.hoaId, hoaId));
        await tx.delete(hoaAreas).where(eq(hoaAreas.hoaId, hoaId));
        const [hoa] = await tx
          .delete(hoas)
          .where(eq(hoas.id, hoaId))
          .returning({ name: hoas.name });
        if (hoa === undefined) {
          throw new NotFoundError();
        }
        await tx.insert(auditEntries).values({
          actorAccountId: caller.accountId,
          action: HOA_DELETED,
          targetType: 'hoa',
          targetId: hoaId,
          details: { hoa: hoa.name },
        });
      }),
    );
    this.logger.event('hoa_deleted', { hoaId, accountId: caller.accountId });
  }

  /** Invites an admin to an HOA, or sends an open invite again. */
  async inviteAdmin(caller: Caller, hoaId: number, email: string): Promise<void> {
    const invite = await this.scope.run(hoaId, async (data) => {
      const found = await data.tx.$count(hoas, eq(hoas.id, hoaId));
      if (found === 0) {
        throw new NotFoundError();
      }
      return this.invitesService.prepare(data, { email, role: 'hoa_admin' }, caller.accountId);
    });
    await this.invitesService.deliver(invite);
  }
}

/** An HOA made in the last minute with this name and first admin: the same request, sent twice. */
async function findJustMade(
  tx: Transaction,
  name: string,
  adminEmail: string,
): Promise<{ hoaId: number; emailSent: boolean } | undefined> {
  const [existing] = await tx
    .select({ hoaId: hoas.id, emailSent: openInviteColumns.emailSent })
    .from(hoas)
    .innerJoin(invites, eq(invites.hoaId, hoas.id))
    .where(
      and(
        eq(hoas.name, name),
        eq(invites.email, adminEmail),
        sql`${hoas.createdAt} > now() - interval '1 minute'`,
      ),
    )
    .limit(1);
  return existing;
}
