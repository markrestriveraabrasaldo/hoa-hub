import { Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { NotFoundError } from '../errors/app-errors.js';
import { AppLogger } from '../logging/app-logger.js';
import { HOA_ROLES, hoas, type HoaRole, lots, memberships, sessions } from './auth.schema.js';
import type { Caller } from './caller.js';
import { featuresOn, savedFeatures } from './hoa-features.js';
import { HoaScope, type Transaction } from './hoa-scope.js';
import { NewThings } from './new-things.js';

/** One HOA of the person who asks, for the list that they change with. */
export interface OwnPlace {
  readonly hoaId: number;
  readonly hoaName: string;
  readonly role: HoaRole;
  /** A resident's lot. */
  readonly lotName: string | null;
  /** `waiting` until an admin of that HOA approves the request. It does not open before that. */
  readonly status: 'active' | 'waiting';
  /** What is new in the bell there. Empty for the HOA that is open, whose bell says it, and while waiting. */
  readonly newThings: number | null;
}

/** The HOAs of one account (second-hoa spec). Only ever the caller's own: nobody can ask for someone else's. */
@Injectable()
export class PlacesService {
  constructor(
    private readonly scope: HoaScope,
    private readonly newThings: NewThings,
    private readonly logger: AppLogger,
  ) {}

  /** In the order they were joined. None for an estate's people and a Product Owner, who never change. */
  async own(caller: Caller): Promise<OwnPlace[]> {
    if (caller.isProductOwner || caller.estateMembership !== undefined) {
      return [];
    }
    // Across HOAs, because it is about the caller's own rows in several. It reads no others.
    const rows = await this.scope.runAcrossHoas((tx) =>
      tx
        .select({
          id: memberships.id,
          hoaId: hoas.id,
          hoaName: hoas.name,
          role: memberships.role,
          status: memberships.status,
          lotId: memberships.lotId,
          lotName: lots.name,
          features: savedFeatures(memberships.hoaId),
        })
        .from(memberships)
        .innerJoin(hoas, eq(hoas.id, memberships.hoaId))
        .leftJoin(lots, and(eq(lots.id, memberships.lotId), eq(lots.hoaId, memberships.hoaId)))
        .where(
          and(
            eq(memberships.accountId, caller.accountId),
            inArray(memberships.status, ['active', 'pending']),
          ),
        )
        .orderBy(asc(memberships.id)),
    );
    const places: OwnPlace[] = [];
    for (const { id, hoaId, hoaName, lotId, lotName, ...row } of rows) {
      const role = HOA_ROLES.find((one) => one === row.role);
      if (role === undefined) {
        continue;
      }
      const isActive = row.status === 'active';
      const isOpen = id === caller.membership?.id;
      places.push({
        hoaId,
        hoaName,
        role,
        lotName,
        status: isActive ? 'active' : 'waiting',
        // Each HOA is counted on its own, under its own row security.
        newThings:
          isActive && !isOpen
            ? await this.newThings.count({
                ...caller,
                membership: {
                  id,
                  hoaId,
                  hoaName,
                  role,
                  lotId,
                  features: featuresOn(row.features),
                },
              })
            : null,
      });
    }
    return places;
  }

  /**
   * Opens another HOA of the caller on this device. An HOA that does not
   * exist, one they are not in and one that still waits get the same answer.
   */
  async open({ accountId }: Caller, sessionId: number, hoaId: number): Promise<void> {
    await this.scope.runAcrossHoas(async (tx) => {
      const [place] = await tx
        .select({ id: memberships.id })
        .from(memberships)
        .where(
          and(
            eq(memberships.accountId, accountId),
            eq(memberships.hoaId, hoaId),
            eq(memberships.status, 'active'),
          ),
        );
      if (place === undefined) {
        throw new NotFoundError();
      }
      await openPlace(tx, { accountId, sessionId, placeId: place.id });
    });
    this.logger.event('hoa_opened', { accountId, hoaId });
  }
}

/** Opens a place of the account on one device, and the next time it signs in. `tx` must be across HOAs. */
export async function openPlace(
  tx: Transaction,
  {
    accountId,
    sessionId,
    placeId,
  }: { readonly accountId: number; readonly sessionId: number; readonly placeId: number },
): Promise<void> {
  const isTheirs = and(
    eq(memberships.id, placeId),
    eq(memberships.accountId, accountId),
    eq(memberships.status, 'active'),
  );
  await tx
    .update(memberships)
    .set({ lastOpenedAt: sql`now()` })
    .where(isTheirs);
  await tx
    .update(sessions)
    .set({ openMembershipId: placeId })
    .where(and(eq(sessions.id, sessionId), eq(sessions.accountId, accountId)));
}
