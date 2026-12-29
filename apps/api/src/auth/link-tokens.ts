import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, like, sql } from 'drizzle-orm';
import { DATABASE, type Database } from '../database/database.js';
import { EmailSentRecentlyError, LinkNotValidError } from './auth-errors.js';
import { accounts, linkTokens } from './auth.schema.js';
import type { Transaction } from './hoa-scope.js';

/** What an emailed link is for. A token made for one purpose never works for another. */
export type LinkPurpose = 'verify-email' | 'reset-password';

/**
 * An email that is limited to one a minute like the others, although it holds
 * no secret link. Its token is thrown away.
 */
export type NoticePurpose = 'email-has-account';

/** An email of one kind goes to one account at most once in this many seconds (design Decision 8). */
export const EMAIL_RESEND_WAIT_SECONDS = 60;

const TOKEN_BYTES = 32;

/** A new secret for an emailed link: long, random, and safe in an address. */
export function newLinkToken(): string {
  return randomBytes(TOKEN_BYTES).toString('base64url');
}

/** What is stored in place of the token (SEC-7). */
export function hashLinkToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/**
 * The secret tokens in emailed links (design Decision 7, SEC-7). A token is
 * long and random, works once, and expires. Only its hash is stored, so the
 * database never holds a working link.
 *
 * A row's `identifier` is the purpose and the token's hash. Its `value` is
 * the id of the account the link was sent to.
 */
@Injectable()
export class LinkTokens {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  /**
   * Makes the token for a new link to email to this account. Earlier links of
   * the same purpose stop working. Throws `EmailSentRecentlyError` when the
   * last one was made less than a minute ago.
   */
  issue(
    purpose: LinkPurpose | NoticePurpose,
    accountId: number,
    validForHours: number,
  ): Promise<string> {
    return this.db.transaction(async (tx) => {
      // Two requests at the same moment queue here, so only one gets a link.
      await tx
        .select({ id: accounts.id })
        .from(accounts)
        .where(eq(accounts.id, accountId))
        .for('update');

      const [wait] = await tx
        .select({
          // Zero when no link was sent before.
          seconds:
            sql<number>`coalesce(${EMAIL_RESEND_WAIT_SECONDS} - extract(epoch from now() - max(${linkTokens.createdAt})), 0)`.mapWith(
              Number,
            ),
        })
        .from(linkTokens)
        .where(sentTo(purpose, accountId));
      if (wait !== undefined && wait.seconds > 0) {
        throw new EmailSentRecentlyError(Math.ceil(wait.seconds));
      }

      await tx.delete(linkTokens).where(sentTo(purpose, accountId));
      const token = newLinkToken();
      await tx.insert(linkTokens).values({
        identifier: identifierOf(purpose, token),
        value: String(accountId),
        expiresAt: sql`now() + make_interval(hours => ${validForHours})`,
      });
      return token;
    });
  }

  /** Takes back a token whose email could not be sent, so the person can ask again at once. */
  async withdraw(purpose: LinkPurpose | NoticePurpose, token: string): Promise<void> {
    await this.db.delete(linkTokens).where(eq(linkTokens.identifier, identifierOf(purpose, token)));
  }

  /**
   * Uses a token up and does the link's work for the account it was sent to,
   * in one transaction: if the work fails, the link still works. Throws
   * `LinkNotValidError` for a token that is unknown, changed, used or expired.
   */
  redeem<T>(
    purpose: LinkPurpose,
    token: string,
    work: (tx: Transaction, accountId: number) => Promise<T>,
  ): Promise<T> {
    return this.db.transaction(async (tx) => work(tx, await this.redeemIn(tx, purpose, token)));
  }

  /** Throws `LinkNotValidError` if `redeem` would. It does not use the token up. */
  async check(purpose: LinkPurpose, token: string): Promise<void> {
    if ((await this.db.$count(linkTokens, working(purpose, token))) === 0) {
      throw new LinkNotValidError();
    }
  }

  /**
   * `redeem` inside a transaction the caller already has. Gives the id of the
   * account the link was sent to. Whatever follows in that transaction stands
   * or falls together with the token being used up.
   */
  async redeemIn(tx: Transaction, purpose: LinkPurpose, token: string): Promise<number> {
    // Deleting is what makes it single-use: of two opens at once, one finds no row.
    const [used] = await tx
      .delete(linkTokens)
      .where(working(purpose, token))
      .returning({ accountId: linkTokens.value });
    if (used === undefined) {
      throw new LinkNotValidError();
    }
    return Number(used.accountId);
  }
}

function identifierOf(purpose: LinkPurpose | NoticePurpose, token: string): string {
  return `${purpose}:${hashLinkToken(token)}`;
}

/** The link of this token, unless it has expired. */
function working(purpose: LinkPurpose, token: string) {
  return and(
    eq(linkTokens.identifier, identifierOf(purpose, token)),
    gt(linkTokens.expiresAt, sql`now()`),
  );
}

/** The links of one purpose that were sent to one account. */
function sentTo(purpose: LinkPurpose | NoticePurpose, accountId: number) {
  return and(eq(linkTokens.value, String(accountId)), like(linkTokens.identifier, `${purpose}:%`));
}
