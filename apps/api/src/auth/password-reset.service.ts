import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { AppConfig } from '../config/app-config.js';
import { DATABASE, type Database } from '../database/database.js';
import { EmailSender } from '../email/email-sender.js';
import { AppLogger } from '../logging/app-logger.js';
import { AUDIT_ACTIONS, recordAccountEvent } from './audit.js';
import { passwordResetEmail, RESET_LINK_HOURS } from './auth-emails.js';
import { EmailSentRecentlyError } from './auth-errors.js';
import { accountCredentials, accounts, sessions } from './auth.schema.js';
import { HoaScope } from './hoa-scope.js';
import { LinkTokens } from './link-tokens.js';
import { hashPassword } from './password-hashing.js';

/** How a password is marked in `account_credentials`. The auth library's own word. */
const PASSWORD_CREDENTIAL = 'credential';

/**
 * Password reset (sign-in spec): a forgotten password is replaced through an
 * emailed link that works once and expires after an hour.
 */
@Injectable()
export class PasswordResetService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly config: AppConfig,
    private readonly scope: HoaScope,
    private readonly linkTokens: LinkTokens,
    private readonly emailSender: EmailSender,
    private readonly logger: AppLogger,
  ) {}

  /**
   * Emails a reset link if the address has an account. It never says whether
   * it did: an unknown address, a second request within a minute and an email
   * that could not be sent all end the same way, so the answer cannot be used
   * to find out who has an account (SEC-8).
   */
  async request(email: string): Promise<void> {
    const [account] = await this.db
      .select({ id: accounts.id, email: accounts.email })
      .from(accounts)
      .where(eq(accounts.email, email))
      .limit(1);
    if (account !== undefined) {
      // Not waited for. Waiting would make the answer slower for a real
      // account than for an unknown address, which would give the account away.
      void this.sendLink(account);
    }
  }

  /** Never throws, because nobody is waiting for it. What went wrong is in the log. */
  private async sendLink(account: { readonly id: number; readonly email: string }): Promise<void> {
    const accountId = account.id;
    try {
      const token = await this.linkTokens.issue('reset-password', accountId, RESET_LINK_HOURS);
      try {
        await this.emailSender.send(passwordResetEmail(account.email, this.config.appUrl, token));
      } catch (error) {
        // Taken back, so the person can ask again at once.
        await this.linkTokens.withdraw('reset-password', token);
        throw error;
      }
      this.logger.event('password_reset_email_sent', { accountId });
    } catch (error) {
      if (error instanceof EmailSentRecentlyError) {
        this.logger.event('password_reset_email_skipped', { accountId });
      } else {
        this.logger.error('password_reset_email_not_sent', error, { accountId });
      }
    }
  }

  /**
   * Sets a new password for the account the link was sent to, and for no
   * other. In one transaction the link is used up, the password changes,
   * every session of the account ends, a lockout is lifted and the reset is
   * written to the audit trail. Throws `LinkNotValidError` for a link that
   * is unknown, changed, used or expired, and then nothing changes.
   */
  async reset(token: string, newPassword: string): Promise<void> {
    const passwordHash = await hashPassword(newPassword);

    // Across HOAs: nobody is signed in, and the audit entry goes to the account's own HOA.
    const accountId = await this.scope.runAcrossHoas(async (tx) => {
      const id = await this.linkTokens.redeemIn(tx, 'reset-password', token);

      const changed = await tx
        .update(accountCredentials)
        .set({ passwordHash })
        .where(
          and(
            eq(accountCredentials.accountId, id),
            eq(accountCredentials.providerId, PASSWORD_CREDENTIAL),
          ),
        )
        .returning({ id: accountCredentials.id });
      if (changed.length === 0) {
        // An account that only ever signed in with Google gets its first password.
        await tx.insert(accountCredentials).values({
          accountId: id,
          providerId: PASSWORD_CREDENTIAL,
          providerAccountId: String(id),
          passwordHash,
        });
      }

      // Signed out everywhere: whoever knew the old password is out too.
      await tx.delete(sessions).where(eq(sessions.accountId, id));
      // The owner has proved who they are, so a lockout no longer protects anything.
      await tx
        .update(accounts)
        .set({ failedSignInCount: 0, lockedUntil: null })
        .where(eq(accounts.id, id));
      await recordAccountEvent(tx, {
        action: AUDIT_ACTIONS.passwordReset,
        accountId: id,
        actorAccountId: id,
      });
      return id;
    });
    this.logger.event('password_reset', { accountId });
  }
}
