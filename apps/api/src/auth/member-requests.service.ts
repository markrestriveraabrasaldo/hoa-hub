import { Injectable } from '@nestjs/common';
import { and, asc, desc, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { AppConfig } from '../config/app-config.js';
import type { EmailMessage } from '../email/email-sender.js';
import { EmailSender } from '../email/email-sender.js';
import { NotFoundError } from '../errors/app-errors.js';
import { AppLogger } from '../logging/app-logger.js';
import { AUDIT_ACTIONS } from './audit.js';
import { requestApprovedEmail, requestRejectedEmail } from './auth-emails.js';
import { RequestAlreadyHandledError } from './auth-errors.js';
import type { Page, PageInput } from './auth-input.js';
import { accounts, auditEntries, hoas, lots, memberships, type Residency } from './auth.schema.js';
import type { Caller } from './caller.js';
import { type HoaData, HoaScope } from './hoa-scope.js';

/** A request to join, as an HOA Admin sees it. */
export interface WaitingRequest {
  readonly id: number;
  readonly name: string;
  readonly email: string;
  readonly lotName: string;
  readonly residency: Residency;
  readonly requestedAt: Date;
  /** How many approved members the lot already has. */
  readonly lotMemberCount: number;
  readonly reminded: boolean;
  /** True when this HOA removed the same person before. */
  readonly removedBefore: boolean;
}

/** The caller's own request, for the page they see while they have no access. */
export interface OwnRequest {
  readonly hoaName: string;
  readonly lotName: string;
  readonly residency: Residency;
  readonly requestedAt: Date;
  readonly status: 'pending' | 'rejected' | 'expired';
}

type Decision = 'approved' | 'rejected';

/** Requests to join an HOA, and an admin's answer to them (membership spec, "Admin approval of members"). */
@Injectable()
export class MemberRequestsService {
  constructor(
    private readonly scope: HoaScope,
    private readonly config: AppConfig,
    private readonly emailSender: EmailSender,
    private readonly logger: AppLogger,
  ) {}

  /** Who is waiting in the caller's HOA, the longest first. Not anyone who has yet to verify their email. */
  list(caller: Caller, { page, pageSize }: PageInput): Promise<Page<WaitingRequest>> {
    return this.scope.runFor(caller, async (data) => {
      const membersPerLot = data.tx
        .select({ lotId: memberships.lotId, members: sql<number>`count(*)::int`.as('members') })
        .from(memberships)
        .where(
          data.owns(memberships, eq(memberships.status, 'active'), isNotNull(memberships.lotId)),
        )
        .groupBy(memberships.lotId)
        .as('members_per_lot');
      const removedBefore = data.tx
        .selectDistinct({ accountId: memberships.accountId })
        .from(memberships)
        .where(data.owns(memberships, eq(memberships.status, 'removed')))
        .as('removed_before');
      const items = await data.tx
        .select({
          id: memberships.id,
          name: accounts.name,
          email: accounts.email,
          lotName: lots.name,
          // The database makes sure a member has both a lot and this.
          residency: sql<Residency>`${memberships.residency}`,
          requestedAt: memberships.createdAt,
          lotMemberCount: sql<number>`coalesce(${membersPerLot.members}, 0)`,
          reminded: sql<boolean>`${memberships.remindedAt} IS NOT NULL`,
          removedBefore: sql<boolean>`${removedBefore.accountId} IS NOT NULL`,
        })
        .from(memberships)
        .innerJoin(accounts, eq(accounts.id, memberships.accountId))
        .innerJoin(lots, eq(lots.id, memberships.lotId))
        .leftJoin(membersPerLot, eq(membersPerLot.lotId, memberships.lotId))
        .leftJoin(removedBefore, eq(removedBefore.accountId, memberships.accountId))
        .where(waiting(data))
        .orderBy(asc(memberships.createdAt), asc(memberships.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize);
      return { items, total: await countWaitingRequests(data) };
    });
  }

  /** The caller's own request, if they made one and it did not let them in. */
  own(caller: Caller): Promise<OwnRequest | null> {
    // Across HOAs: without an active membership the caller has no HOA to open.
    // It reads only the caller's own row.
    return this.scope.runAcrossHoas(async (tx) => {
      const [request] = await tx
        .select({
          hoaName: hoas.name,
          lotName: lots.name,
          residency: sql<Residency>`${memberships.residency}`,
          requestedAt: memberships.createdAt,
          status: sql<OwnRequest['status']>`${memberships.status}`,
        })
        .from(memberships)
        .innerJoin(hoas, eq(hoas.id, memberships.hoaId))
        .innerJoin(lots, eq(lots.id, memberships.lotId))
        .where(
          and(
            eq(memberships.accountId, caller.accountId),
            inArray(memberships.status, ['pending', 'rejected', 'expired']),
          ),
        )
        .orderBy(desc(memberships.id))
        .limit(1);
      return caller.membership === undefined ? (request ?? null) : null;
    });
  }

  approve(caller: Caller, requestId: number): Promise<{ emailSent: boolean }> {
    return this.decide(caller, requestId, 'approved');
  }

  reject(caller: Caller, requestId: number): Promise<{ emailSent: boolean }> {
    return this.decide(caller, requestId, 'rejected');
  }

  /**
   * Applies a decision if the request is still waiting, so of two admins at
   * once only the first counts (design Decision 9). The decision stands even
   * when the email about it cannot be sent.
   */
  private async decide(
    caller: Caller,
    requestId: number,
    decision: Decision,
  ): Promise<{ emailSent: boolean }> {
    const { accountId, email, hoaId, hoaName } = await this.scope.runFor(caller, async (data) => {
      const [request] = await data.tx
        .select({ accountId: memberships.accountId, email: accounts.email, hoaName: hoas.name })
        .from(memberships)
        .innerJoin(accounts, eq(accounts.id, memberships.accountId))
        .innerJoin(hoas, eq(hoas.id, memberships.hoaId))
        .where(
          data.owns(
            memberships,
            eq(memberships.id, requestId),
            // A place in the HOA that began with an invite was never a request.
            eq(memberships.role, 'hoa_member'),
            eq(accounts.emailVerified, true),
          ),
        )
        // Waits for a removal of the same person in another HOA, which ends this request.
        .for('update', { of: accounts });
      if (request === undefined) {
        throw new NotFoundError();
      }
      // A second admin waits here for the first, and then finds nothing pending.
      const decided = await data.tx
        .update(memberships)
        .set({
          status: decision === 'approved' ? 'active' : 'rejected',
          ...(decision === 'approved' ? { joinedAt: sql`now()` } : {}),
          updatedAt: sql`now()`,
        })
        .where(
          data.owns(memberships, eq(memberships.id, requestId), eq(memberships.status, 'pending')),
        )
        .returning({ id: memberships.id });
      if (decided.length === 0) {
        throw new RequestAlreadyHandledError();
      }
      await data.tx.insert(auditEntries).values({
        hoaId: data.hoaId,
        actorAccountId: caller.accountId,
        action:
          decision === 'approved' ? AUDIT_ACTIONS.memberApproved : AUDIT_ACTIONS.memberRejected,
        targetType: 'account',
        targetId: request.accountId,
      });
      return { ...request, hoaId: data.hoaId };
    });
    this.logger.event(`join_request_${decision}`, {
      accountId,
      hoaId,
      actorAccountId: caller.accountId,
    });

    const message =
      decision === 'approved'
        ? requestApprovedEmail(email, this.config.appUrl, { id: hoaId, name: hoaName })
        : requestRejectedEmail(email, hoaName);
    return { emailSent: await this.tell(message, { accountId, hoaId }) };
  }

  private async tell(
    message: EmailMessage,
    about: { readonly accountId: number; readonly hoaId: number },
  ): Promise<boolean> {
    try {
      await this.emailSender.send(message);
      return true;
    } catch (error) {
      this.logger.error('join_decision_email_not_sent', error, about);
      return false;
    }
  }
}

/** Not anyone who has yet to verify their email. Join `accounts` to it. */
function waiting(data: HoaData) {
  return data.owns(
    memberships,
    eq(memberships.status, 'pending'),
    eq(accounts.emailVerified, true),
  );
}

/** How many people wait to be let in. */
export async function countWaitingRequests(data: HoaData): Promise<number> {
  const [all] = await data.tx
    .select({ total: sql<number>`count(*)::int` })
    .from(memberships)
    .innerJoin(accounts, eq(accounts.id, memberships.accountId))
    .where(waiting(data));
  return all?.total ?? 0;
}
