import { Injectable } from '@nestjs/common';
import { and, desc, eq, gt, isNotNull, isNull, lte, ne, or, type SQL, sql } from 'drizzle-orm';
import { AppConfig } from '../config/app-config.js';
import { EmailSender } from '../email/email-sender.js';
import { AppLogger } from '../logging/app-logger.js';
import { AUDIT_ACTIONS, PRODUCT_OWNER_AUDIT_ACTIONS } from './audit.js';
import { INVITE_LINK_DAYS, inviteEmail } from './auth-emails.js';
import {
  AlreadyInHoaError,
  EmailCouldNotBeSentError,
  EmailHasAccountError,
  EmailSentRecentlyError,
  InviteNotValidError,
} from './auth-errors.js';
import type { Page, PageInput } from './auth-input.js';
import {
  accounts,
  auditEntries,
  estates,
  hoas,
  type InvitedRole,
  type InviteRole,
  invites,
  memberships,
} from './auth.schema.js';
import { type Caller, hasGuards } from './caller.js';
import { HoaScope, type Owner, type OwnerData, type Transaction } from './hoa-scope.js';
import { InvalidInputError } from '../errors/app-errors.js';
import { findExisting, startOver } from './join-request.js';
import { EMAIL_RESEND_WAIT_SECONDS, hashLinkToken, newLinkToken } from './link-tokens.js';
import { savePasswordHash } from './password-credential.js';
import { hashPassword } from './password-hashing.js';
import { forgetSignInCode } from './sign-in-code.service.js';

/** Who to invite, and as what. */
export interface InviteRequest {
  readonly email: string;
  readonly role: InviteRole;
}

/** What the invite page shows. */
export interface InviteDetails {
  readonly email: string;
  readonly role: InvitedRole;
  /** The HOA or the estate it is for. The app itself for a Product Owner. */
  readonly organisation: string;
}

/** An invite that is stored but not emailed yet. Only `deliver` may see the token. */
export interface PreparedInvite extends InviteRequest {
  readonly id: number;
  readonly owner: Owner;
  /** The HOA or the estate it is for. */
  readonly organisation: string;
  readonly token: string;
}

/** An invite nobody has accepted yet, as the person who sent it sees it. */
export interface OpenInvite {
  readonly id: number;
  readonly email: string;
  readonly role: InviteRole;
  readonly expiresAt: Date;
  readonly expired: boolean;
  /** False when the last email could not be sent. */
  readonly emailSent: boolean;
}

/** The columns of `OpenInvite`. */
export const openInviteColumns = {
  id: invites.id,
  email: invites.email,
  // An HOA or an estate has no invites for Product Owners (`invites_role_valid`).
  role: sql<InviteRole>`${invites.role}`,
  expiresAt: invites.expiresAt,
  expired: sql<boolean>`${invites.expiresAt} <= now()`,
  emailSent: sql<boolean>`${invites.emailSentAt} IS NOT NULL`,
};

/**
 * Invitations for admins and guards (membership spec). An invite belongs
 * to one HOA or one estate, works once and lasts 7 days. Inviting the same email again
 * replaces the old link, which is also how an invite is sent again.
 */
@Injectable()
export class InvitesService {
  constructor(
    private readonly scope: HoaScope,
    private readonly config: AppConfig,
    private readonly emailSender: EmailSender,
    private readonly logger: AppLogger,
  ) {}

  /**
   * An admin invites someone to their own HOA or estate. Throws
   * `EmailCouldNotBeSentError` when the email fails. The invite then stays
   * in the list, to be sent again.
   */
  async invite(caller: Caller, request: InviteRequest): Promise<void> {
    if (request.role === 'security' && !hasGuards(caller)) {
      throw new InvalidInputError([{ field: 'role', message: 'Choose HOA Admin.' }]);
    }
    const prepared = await this.scope.runForOwner(caller, (data) =>
      this.prepare(data, request, caller.accountId),
    );
    await this.deliver(prepared);
  }

  /** The open invites of the caller's HOA or estate, newest first. */
  list(caller: Caller, { page, pageSize }: PageInput): Promise<Page<OpenInvite>> {
    return this.scope.runForOwner(caller, async (data) => {
      const open = data.owns(
        invites,
        isNull(invites.acceptedAt),
        hasGuards(caller) ? undefined : ne(invites.role, 'security'),
      );
      const items = await data.tx
        .select(openInviteColumns)
        .from(invites)
        .where(open)
        .orderBy(desc(invites.createdAt), desc(invites.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize);
      return { items, total: await data.tx.$count(invites, open) };
    });
  }

  /**
   * Stores an invite inside the caller's transaction. Call `deliver` once
   * that transaction has committed (API-15).
   */
  async prepare(
    data: OwnerData,
    { email, role }: InviteRequest,
    invitedByAccountId: number,
  ): Promise<PreparedInvite> {
    const { tx, owner } = data;
    const organisation = await nameOf(data);
    if (role === (owner.hoaId === null ? 'hoa_admin' : 'estate_admin')) {
      throw new InvalidInputError([{ field: 'role', message: 'Choose Security or an admin.' }]);
    }
    const [alreadyIn] = await tx
      .select({ id: memberships.id })
      .from(memberships)
      .innerJoin(accounts, eq(accounts.id, memberships.accountId))
      .where(data.owns(memberships, eq(memberships.status, 'active'), eq(accounts.email, email)))
      .limit(1);
    if (alreadyIn !== undefined) {
      // Safe to say: the admin can see who is here.
      throw new AlreadyInHoaError();
    }

    const token = newLinkToken();
    const link = {
      role,
      tokenHash: hashLinkToken(token),
      invitedByAccountId,
      expiresAt: sql`now() + make_interval(days => ${INVITE_LINK_DAYS})`,
      emailSentAt: sql`now()`,
    };
    const [saved] = await tx
      .insert(invites)
      .values({ ...owner, email, ...link })
      .onConflictDoUpdate({
        target: [owner.hoaId === null ? invites.estateId : invites.hoaId, invites.email],
        targetWhere: isNull(invites.acceptedAt),
        set: link,
        // At most one email a minute (design Decision 8). Of two requests at
        // the same moment, the second waits here and then changes nothing.
        setWhere: or(
          isNull(invites.emailSentAt),
          lte(
            invites.emailSentAt,
            sql`now() - make_interval(secs => ${EMAIL_RESEND_WAIT_SECONDS})`,
          ),
        ),
      })
      .returning({ id: invites.id });
    if (saved === undefined) {
      throw new EmailSentRecentlyError(
        await secondsUntilNextEmail(
          tx,
          data.owns(invites, eq(invites.email, email), isNull(invites.acceptedAt)),
        ),
      );
    }

    await tx.insert(auditEntries).values({
      ...owner,
      actorAccountId: invitedByAccountId,
      action: AUDIT_ACTIONS.inviteSent,
      targetType: 'invite',
      targetId: saved.id,
      details: { role },
    });
    return { id: saved.id, owner, organisation, email, role, token };
  }

  /** Emails a stored invite. When that fails the invite is marked unsent, so it can be sent again at once. */
  async deliver(invite: PreparedInvite): Promise<void> {
    const { id, owner } = invite;
    try {
      await this.emailSender.send(inviteEmail(invite.email, this.config.appUrl, invite));
    } catch (error) {
      this.logger.error('invite_email_not_sent', error, { inviteId: id, ...owner });
      await this.scope.runAs(owner, (data) =>
        data.tx
          .update(invites)
          .set({ emailSentAt: null })
          // Not if a newer link has replaced this one since.
          .where(
            data.owns(
              invites,
              eq(invites.id, id),
              eq(invites.tokenHash, hashLinkToken(invite.token)),
            ),
          ),
      );
      throw new EmailCouldNotBeSentError();
    }
    this.logger.event('invite_email_sent', { inviteId: id, ...owner });
  }

  /**
   * What the invite page shows before the person accepts. Whoever holds the
   * link received it at that address, so showing them the address is safe.
   */
  lookUp(token: string): Promise<InviteDetails> {
    // Across HOAs: nobody is signed in, and the link is what names the HOA or the estate.
    return this.scope.runAcrossHoas(async (tx) => {
      const [invite] = await tx
        .select({
          organisation: sql<string>`coalesce(${hoas.name}, ${estates.name}, 'HOA Hub')`,
          role: invites.role,
          email: invites.email,
        })
        .from(invites)
        .leftJoin(hoas, eq(hoas.id, invites.hoaId))
        .leftJoin(estates, eq(estates.id, invites.estateId))
        .where(usable(token))
        .limit(1);
      if (invite === undefined) {
        throw new InviteNotValidError();
      }
      return invite;
    });
  }

  /**
   * Creates the account the invite is for. The HOA or estate, the role and the
   * email all come from the invite. In one transaction the link is used up and the
   * account, its password and its membership are made, or none of it is.
   *
   * Someone the same HOA or estate removed gets their account back, with the name its history
   * knows them by and the new password.
   */
  async accept(token: string, person: { name: string; password: string }): Promise<void> {
    const passwordHash = await hashPassword(person.password);

    // Across HOAs, for the same reason as `lookUp`.
    const accepted = await this.scope.runAcrossHoas(async (tx) => {
      // Marking it used is what makes it single-use: of two at once, one finds no row.
      const [invite] = await tx
        .update(invites)
        .set({ acceptedAt: sql`now()` })
        .where(usable(token))
        .returning({
          hoaId: invites.hoaId,
          estateId: invites.estateId,
          role: invites.role,
          email: invites.email,
        });
      if (invite === undefined) {
        throw new InviteNotValidError();
      }

      if (invite.role === 'product_owner') {
        const accountId = await becomeProductOwner(tx, invite.email, person.name);
        await savePasswordHash(tx, accountId, passwordHash);
        return { accountId, hoaId: null, estateId: null };
      }

      const [account] = await tx
        .insert(accounts)
        // The link arrived at this address, which proves the address is theirs.
        .values({ name: person.name, email: invite.email, emailVerified: true })
        .onConflictDoNothing({ target: accounts.email })
        .returning({ id: accounts.id });
      const accountId = account?.id ?? (await takeBack(tx, invite));
      await savePasswordHash(tx, accountId, passwordHash);
      await tx.insert(memberships).values({
        accountId,
        hoaId: invite.hoaId,
        estateId: invite.estateId,
        role: invite.role,
        status: 'active',
      });
      await tx.insert(auditEntries).values({
        hoaId: invite.hoaId,
        estateId: invite.estateId,
        actorAccountId: accountId,
        action: AUDIT_ACTIONS.inviteAccepted,
        targetType: 'account',
        targetId: accountId,
        details: { role: invite.role },
      });
      return { accountId, hoaId: invite.hoaId, estateId: invite.estateId };
    });
    this.logger.event('invite_accepted', accepted);
  }
}

/** The account of a new Product Owner, or the one of someone who was one before and was removed. Refuses any other. */
async function becomeProductOwner(tx: Transaction, email: string, name: string): Promise<number> {
  const [added] = await tx
    .insert(accounts)
    // The link arrived at this address, which proves the address is theirs.
    .values({ name, email, emailVerified: true, isProductOwner: true })
    .onConflictDoNothing({ target: accounts.email })
    .returning({ id: accounts.id });
  let accountId = added?.id;
  if (accountId === undefined) {
    const [back] = await tx
      .update(accounts)
      .set({
        isProductOwner: true,
        productOwnerUntil: null,
        emailVerified: true,
        failedSignInCount: 0,
        lockedUntil: null,
        updatedAt: sql`now()`,
      })
      .where(and(eq(accounts.email, email), isNotNull(accounts.productOwnerUntil)))
      .returning({ id: accounts.id });
    if (back === undefined) {
      throw new EmailHasAccountError();
    }
    accountId = back.id;
    await startOver(tx, accountId);
    await forgetSignInCode(tx, accountId);
  }
  await tx.insert(auditEntries).values({
    actorAccountId: accountId,
    action: PRODUCT_OWNER_AUDIT_ACTIONS.productOwnerJoined,
    targetType: 'account',
    targetId: accountId,
  });
  return accountId;
}

/** Empties the account of a person the same HOA or estate removed, ready for a new password. Refuses any other account. */
async function takeBack(
  tx: Transaction,
  invite: Pick<typeof invites.$inferSelect, 'email' | 'hoaId' | 'estateId'>,
): Promise<number> {
  const existing = await findExisting(tx, invite.email, invite);
  if (existing.state === 'taken' || !existing.wasRemoved) {
    throw new EmailHasAccountError();
  }
  await startOver(tx, existing.accountId);
  await tx
    .update(accounts)
    // The link arrived at this address, which proves the address is theirs.
    .set({ emailVerified: true, failedSignInCount: 0, lockedUntil: null, updatedAt: sql`now()` })
    .where(eq(accounts.id, existing.accountId));
  return existing.accountId;
}

/** The invite this token opens, if it was not used and has not expired. */
function usable(token: string) {
  return and(
    eq(invites.tokenHash, hashLinkToken(token)),
    isNull(invites.acceptedAt),
    gt(invites.expiresAt, sql`now()`),
  );
}

async function nameOf({ tx, owner }: OwnerData): Promise<string> {
  const [found] =
    owner.hoaId === null
      ? await tx.select({ name: estates.name }).from(estates).where(eq(estates.id, owner.estateId))
      : await tx.select({ name: hoas.name }).from(hoas).where(eq(hoas.id, owner.hoaId));
  if (found === undefined) {
    throw new Error('An invite needs an HOA or an estate that exists.');
  }
  return found.name;
}

/** How long until an open invite may be emailed again. `which` picks the invite. */
export async function secondsUntilNextEmail(tx: Transaction, which: SQL): Promise<number> {
  const [row] = await tx
    .select({
      seconds:
        sql<number>`${EMAIL_RESEND_WAIT_SECONDS} - extract(epoch from now() - ${invites.emailSentAt})`.mapWith(
          Number,
        ),
    })
    .from(invites)
    .where(which);
  return Math.min(EMAIL_RESEND_WAIT_SECONDS, Math.max(1, Math.ceil(row?.seconds ?? 1)));
}
