import { Injectable } from '@nestjs/common';
import { and, desc, eq, gt, isNull, lte, or, sql } from 'drizzle-orm';
import { AppConfig } from '../config/app-config.js';
import { EmailSender } from '../email/email-sender.js';
import { AppLogger } from '../logging/app-logger.js';
import { AUDIT_ACTIONS } from './audit.js';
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
  hoas,
  type InviteRole,
  invites,
  memberships,
} from './auth.schema.js';
import type { Caller } from './caller.js';
import { type HoaData, HoaScope, type Transaction } from './hoa-scope.js';
import { findExisting, startOver } from './join-request.js';
import { EMAIL_RESEND_WAIT_SECONDS, hashLinkToken, newLinkToken } from './link-tokens.js';
import { savePasswordHash } from './password-credential.js';
import { hashPassword } from './password-hashing.js';

/** Who to invite, and as what. */
export interface InviteRequest {
  readonly email: string;
  readonly role: InviteRole;
}

/** An invite that is stored but not emailed yet. Only `deliver` may see the token. */
export interface PreparedInvite extends InviteRequest {
  readonly id: number;
  readonly hoaId: number;
  readonly hoaName: string;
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
  role: invites.role,
  expiresAt: invites.expiresAt,
  expired: sql<boolean>`${invites.expiresAt} <= now()`,
  emailSent: sql<boolean>`${invites.emailSentAt} IS NOT NULL`,
};

/**
 * Invitations for HOA Admins and guards (membership spec). An invite belongs
 * to one HOA, works once and lasts 7 days. Inviting the same email again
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
   * An HOA Admin invites someone to their own HOA. Throws
   * `EmailCouldNotBeSentError` when the email fails. The invite then stays
   * in the list, to be sent again.
   */
  async invite(caller: Caller, request: InviteRequest): Promise<void> {
    const prepared = await this.scope.runFor(caller, (data) =>
      this.prepare(data, request, caller.accountId),
    );
    await this.deliver(prepared);
  }

  /** The caller's HOA's open invites, newest first. */
  list(caller: Caller, { page, pageSize }: PageInput): Promise<Page<OpenInvite>> {
    return this.scope.runFor(caller, async (data) => {
      const open = data.owns(invites, isNull(invites.acceptedAt));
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
    data: HoaData,
    { email, role }: InviteRequest,
    invitedByAccountId: number,
  ): Promise<PreparedInvite> {
    const { tx, hoaId } = data;
    const [hoa] = await tx.select({ name: hoas.name }).from(hoas).where(eq(hoas.id, hoaId));
    if (hoa === undefined) {
      throw new Error('An invite needs an HOA that exists.');
    }
    const [alreadyIn] = await tx
      .select({ id: memberships.id })
      .from(memberships)
      .innerJoin(accounts, eq(accounts.id, memberships.accountId))
      .where(data.owns(memberships, eq(memberships.status, 'active'), eq(accounts.email, email)))
      .limit(1);
    if (alreadyIn !== undefined) {
      // Safe to say: the admin can see their own HOA's people.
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
      .values({ hoaId, email, ...link })
      .onConflictDoUpdate({
        target: [invites.hoaId, invites.email],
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
      throw new EmailSentRecentlyError(await secondsUntilNextEmail(data, email));
    }

    await tx.insert(auditEntries).values({
      hoaId,
      actorAccountId: invitedByAccountId,
      action: AUDIT_ACTIONS.inviteSent,
      targetType: 'invite',
      targetId: saved.id,
      details: { role },
    });
    return { id: saved.id, hoaId, hoaName: hoa.name, email, role, token };
  }

  /** Emails a stored invite. When that fails the invite is marked unsent, so it can be sent again at once. */
  async deliver(invite: PreparedInvite): Promise<void> {
    const { id, hoaId } = invite;
    try {
      await this.emailSender.send(inviteEmail(invite.email, this.config.appUrl, invite));
    } catch (error) {
      this.logger.error('invite_email_not_sent', error, { inviteId: id, hoaId });
      await this.scope.run(hoaId, (data) =>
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
    this.logger.event('invite_email_sent', { inviteId: id, hoaId });
  }

  /**
   * What the invite page shows before the person accepts. Whoever holds the
   * link received it at that address, so showing them the address is safe.
   */
  lookUp(token: string): Promise<{ hoaName: string; role: InviteRole; email: string }> {
    // Across HOAs: nobody is signed in, and the link is what names the HOA.
    return this.scope.runAcrossHoas(async (tx) => {
      const [invite] = await tx
        .select({ hoaName: hoas.name, role: invites.role, email: invites.email })
        .from(invites)
        .innerJoin(hoas, eq(hoas.id, invites.hoaId))
        .where(usable(token))
        .limit(1);
      if (invite === undefined) {
        throw new InviteNotValidError();
      }
      return invite;
    });
  }

  /**
   * Creates the account the invite is for. The HOA, the role and the email
   * all come from the invite. In one transaction the link is used up and the
   * account, its password and its membership are made, or none of it is.
   *
   * Someone this HOA removed gets their account back, with the name its history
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
        .returning({ hoaId: invites.hoaId, role: invites.role, email: invites.email });
      if (invite === undefined) {
        throw new InviteNotValidError();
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
        role: invite.role,
        status: 'active',
      });
      await tx.insert(auditEntries).values({
        hoaId: invite.hoaId,
        actorAccountId: accountId,
        action: AUDIT_ACTIONS.inviteAccepted,
        targetType: 'account',
        targetId: accountId,
        details: { role: invite.role },
      });
      return { accountId, hoaId: invite.hoaId };
    });
    this.logger.event('invite_accepted', accepted);
  }
}

/** Empties the account of a person this HOA removed, ready for a new password. Refuses any other account. */
async function takeBack(
  tx: Transaction,
  { email, hoaId }: { readonly email: string; readonly hoaId: number },
): Promise<number> {
  const existing = await findExisting(tx, email, hoaId);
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

async function secondsUntilNextEmail(data: HoaData, email: string): Promise<number> {
  const [row] = await data.tx
    .select({
      seconds:
        sql<number>`${EMAIL_RESEND_WAIT_SECONDS} - extract(epoch from now() - ${invites.emailSentAt})`.mapWith(
          Number,
        ),
    })
    .from(invites)
    .where(data.owns(invites, eq(invites.email, email), isNull(invites.acceptedAt)));
  return Math.min(EMAIL_RESEND_WAIT_SECONDS, Math.max(1, Math.ceil(row?.seconds ?? 1)));
}
