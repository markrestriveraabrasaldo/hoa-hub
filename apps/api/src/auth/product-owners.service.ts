import { Injectable } from '@nestjs/common';
import { and, asc, desc, eq, inArray, isNull, lte, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { AppConfig } from '../config/app-config.js';
import { EmailSender } from '../email/email-sender.js';
import { InvalidInputError, NotFoundError, UnauthenticatedError } from '../errors/app-errors.js';
import { AppLogger } from '../logging/app-logger.js';
import { PRODUCT_OWNER_AUDIT_ACTIONS, type ProductOwnerAuditAction } from './audit.js';
import { INVITE_LINK_DAYS, productOwnerInviteEmail } from './auth-emails.js';
import {
  EmailCouldNotBeSentError,
  EmailSentRecentlyError,
  OwnProductOwnerError,
} from './auth-errors.js';
import type { Page, PageInput } from './auth-input.js';
import { accounts, auditEntries, invites, sessions } from './auth.schema.js';
import type { Caller } from './caller.js';
import { HoaScope, type Transaction } from './hoa-scope.js';
import { type OpenInvite, openInviteColumns, secondsUntilNextEmail } from './invites.service.js';
import { EMAIL_RESEND_WAIT_SECONDS, hashLinkToken, newLinkToken } from './link-tokens.js';
import { SignInCodeService } from './sign-in-code.service.js';

export interface ProductOwnerView {
  readonly id: number;
  readonly name: string;
  readonly email: string;
  readonly isYou: boolean;
  readonly addedAt: Date;
  /** Empty for the first one, whom the server added. */
  readonly addedByName: string | null;
}

export type ProductOwnerInvite = Omit<OpenInvite, 'role'>;

export interface ProductOwners {
  readonly owners: readonly ProductOwnerView[];
  readonly invites: readonly ProductOwnerInvite[];
}

/** One line of the history: who did what, and when. */
export interface ProductOwnerEvent {
  readonly id: number;
  readonly at: Date;
  readonly action: ProductOwnerAuditAction;
  readonly actorName: string | null;
  /** Who joined or was removed. */
  readonly personName: string | null;
  /** Where an invite went. Empty once the invite was cancelled. */
  readonly invitedEmail: string | null;
}

const actors = alias(accounts, 'actors');
const inviters = alias(accounts, 'inviters');
// As the unique index says it, so that the database finds the index by it.
const isOpen = sql`${invites.acceptedAt} IS NULL AND ${invites.role} = 'product_owner'`;
const isOfProductOwners = inArray(auditEntries.action, Object.values(PRODUCT_OWNER_AUDIT_ACTIONS));

/**
 * Who the Product Owners are, and adding and removing them (product-owners
 * spec). None of it belongs to an HOA. Inviting and removing need the
 * caller's sign-in code each time, so a phone or computer that was left open
 * is not enough.
 */
@Injectable()
export class ProductOwnersService {
  constructor(
    private readonly scope: HoaScope,
    private readonly signInCodes: SignInCodeService,
    private readonly config: AppConfig,
    private readonly emailSender: EmailSender,
    private readonly logger: AppLogger,
  ) {}

  /** In the order they came in. There are only ever a few, so the list has no pages. */
  list(caller: Caller): Promise<ProductOwners> {
    return this.scope.runAcrossHoas(async (tx) => {
      // Someone who was removed and came back has more than one. The newest counts.
      const accepted = tx
        .selectDistinctOn([invites.email], {
          email: invites.email,
          at: invites.acceptedAt,
          by: invites.invitedByAccountId,
        })
        .from(invites)
        .where(and(eq(invites.role, 'product_owner'), sql`${invites.acceptedAt} IS NOT NULL`))
        .orderBy(invites.email, desc(invites.acceptedAt))
        .as('accepted');
      const owners = await tx
        .select({
          id: accounts.id,
          name: accounts.name,
          email: accounts.email,
          isYou: sql<boolean>`${accounts.id} = ${caller.accountId}`,
          addedAt: sql<Date>`coalesce(${accepted.at}, ${accounts.createdAt})`.mapWith(
            accounts.createdAt,
          ),
          addedByName: inviters.name,
        })
        .from(accounts)
        .leftJoin(accepted, eq(accepted.email, accounts.email))
        .leftJoin(inviters, eq(inviters.id, accepted.by))
        .where(eq(accounts.isProductOwner, true))
        .orderBy(asc(accounts.id));
      const { role: _, ...columns } = openInviteColumns;
      const open = await tx
        .select(columns)
        .from(invites)
        .where(isOpen)
        .orderBy(desc(invites.createdAt), desc(invites.id));
      return { owners, invites: open };
    });
  }

  /** Every invite, arrival and removal, newest first. */
  history({ page, pageSize }: PageInput): Promise<Page<ProductOwnerEvent>> {
    return this.scope.runAcrossHoas(async (tx) => {
      const items = await tx
        .select({
          id: auditEntries.id,
          at: auditEntries.createdAt,
          action: sql<ProductOwnerAuditAction>`${auditEntries.action}`,
          actorName: actors.name,
          personName: accounts.name,
          invitedEmail: invites.email,
        })
        .from(auditEntries)
        .leftJoin(actors, eq(actors.id, auditEntries.actorAccountId))
        .leftJoin(
          accounts,
          and(eq(auditEntries.targetType, 'account'), eq(accounts.id, auditEntries.targetId)),
        )
        .leftJoin(
          invites,
          and(eq(auditEntries.targetType, 'invite'), eq(invites.id, auditEntries.targetId)),
        )
        .where(isOfProductOwners)
        .orderBy(desc(auditEntries.createdAt), desc(auditEntries.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize);
      return { items, total: await tx.$count(auditEntries, isOfProductOwners) };
    });
  }

  /**
   * Invites someone, or sends their invite again with a new link. Throws
   * `EmailCouldNotBeSentError` when the email fails. The invite then stays in
   * the list, to be sent again.
   */
  async invite({ accountId }: Caller, email: string, code: string): Promise<void> {
    const token = newLinkToken();
    let inviteId = 0;
    await this.signInCodes.use(accountId, code, async (tx) => {
      await lockOwn(tx, accountId);
      await refuseTaken(tx, email);
      inviteId = await saveInvite(tx, { email, token, invitedByAccountId: accountId });
      await record(tx, accountId, 'productOwnerInvited', 'invite', inviteId);
    });
    try {
      await this.emailSender.send(productOwnerInviteEmail(email, this.config.appUrl, token));
    } catch (error) {
      this.logger.error('invite_email_not_sent', error, { inviteId });
      await this.scope.runAcrossHoas((tx) =>
        tx
          .update(invites)
          .set({ emailSentAt: null })
          // Not if a newer link has replaced this one since.
          .where(and(eq(invites.id, inviteId), eq(invites.tokenHash, hashLinkToken(token)))),
      );
      throw new EmailCouldNotBeSentError();
    }
    this.logger.event('invite_email_sent', { inviteId });
  }

  /** Its link stops working at once. Needs no code, because it only takes access away. */
  async cancelInvite({ accountId }: Caller, inviteId: number): Promise<void> {
    await this.scope.runAcrossHoas(async (tx) => {
      const cancelled = await tx
        .delete(invites)
        .where(and(eq(invites.id, inviteId), isOpen))
        .returning({ id: invites.id });
      if (cancelled.length === 0) {
        throw new NotFoundError();
      }
      await record(tx, accountId, 'productOwnerInviteCancelled', 'invite', inviteId);
    });
    this.logger.event('invite_cancelled', { inviteId, actorAccountId: accountId });
  }

  /**
   * Ends someone's access and signs them out everywhere. The invites they sent
   * stop working too. Nobody removes themselves, so one always stays.
   */
  async remove({ accountId }: Caller, ownerId: number, code: string): Promise<void> {
    if (ownerId === accountId) {
      throw new OwnProductOwnerError();
    }
    await this.signInCodes.use(accountId, code, async (tx) => {
      // Two who remove each other at the same moment queue here. The second
      // then finds that they are not one any more.
      const owners = await tx
        .select({ id: accounts.id })
        .from(accounts)
        .where(eq(accounts.isProductOwner, true))
        .orderBy(asc(accounts.id))
        .for('update');
      if (!owners.some(({ id }) => id === accountId)) {
        throw new UnauthenticatedError();
      }
      if (!owners.some(({ id }) => id === ownerId)) {
        throw new NotFoundError();
      }
      await tx
        .update(accounts)
        .set({ isProductOwner: false, productOwnerUntil: sql`now()`, updatedAt: sql`now()` })
        .where(eq(accounts.id, ownerId));
      await tx.delete(sessions).where(eq(sessions.accountId, ownerId));
      await tx.delete(invites).where(and(eq(invites.invitedByAccountId, ownerId), isOpen));
      await record(tx, accountId, 'productOwnerRemoved', 'account', ownerId);
    });
    this.logger.event('product_owner_removed', { accountId: ownerId, actorAccountId: accountId });
  }
}

/** Keeps the caller a Product Owner until the transaction ends, or refuses when they no longer are one. */
async function lockOwn(tx: Transaction, accountId: number): Promise<void> {
  const own = await tx
    .select({ id: accounts.id })
    .from(accounts)
    .where(and(eq(accounts.id, accountId), eq(accounts.isProductOwner, true)))
    .for('share');
  if (own.length === 0) {
    throw new UnauthenticatedError();
  }
}

/** Said at once, and only to someone who can open every HOA anyway. A Product Owner who was removed may come back. */
async function refuseTaken(tx: Transaction, email: string): Promise<void> {
  const [taken] = await tx
    .select({ isProductOwner: accounts.isProductOwner })
    .from(accounts)
    .where(and(eq(accounts.email, email), isNull(accounts.productOwnerUntil)));
  if (taken !== undefined) {
    throw new InvalidInputError([
      {
        field: 'email',
        message: taken.isProductOwner
          ? 'This person is a product owner already.'
          : 'This email already has an account in an HOA or estate. Use another one.',
      },
    ]);
  }
}

async function saveInvite(
  tx: Transaction,
  {
    email,
    token,
    invitedByAccountId,
  }: {
    readonly email: string;
    readonly token: string;
    readonly invitedByAccountId: number;
  },
): Promise<number> {
  const link = {
    tokenHash: hashLinkToken(token),
    invitedByAccountId,
    expiresAt: sql`now() + make_interval(days => ${INVITE_LINK_DAYS})`,
    emailSentAt: sql`now()`,
  };
  const [saved] = await tx
    .insert(invites)
    .values({ email, role: 'product_owner', ...link })
    .onConflictDoUpdate({
      target: invites.email,
      targetWhere: isOpen,
      set: link,
      // At most one email a minute (add-auth design, Decision 8).
      setWhere: or(
        isNull(invites.emailSentAt),
        lte(invites.emailSentAt, sql`now() - make_interval(secs => ${EMAIL_RESEND_WAIT_SECONDS})`),
      ),
    })
    .returning({ id: invites.id });
  if (saved === undefined) {
    throw new EmailSentRecentlyError(
      await secondsUntilNextEmail(tx, sql`${eq(invites.email, email)} AND ${isOpen}`),
    );
  }
  return saved.id;
}

function record(
  tx: Transaction,
  actorAccountId: number,
  action: keyof typeof PRODUCT_OWNER_AUDIT_ACTIONS,
  targetType: 'account' | 'invite',
  targetId: number,
) {
  return tx.insert(auditEntries).values({
    actorAccountId,
    action: PRODUCT_OWNER_AUDIT_ACTIONS[action],
    targetType,
    targetId,
  });
}
