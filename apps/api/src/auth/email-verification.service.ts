import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { AppConfig } from '../config/app-config.js';
import { DATABASE, type Database } from '../database/database.js';
import { EmailSender } from '../email/email-sender.js';
import { AppLogger } from '../logging/app-logger.js';
import { VERIFICATION_LINK_HOURS, verificationEmail } from './auth-emails.js';
import { EmailCouldNotBeSentError, EmailSentRecentlyError } from './auth-errors.js';
import { accounts } from './auth.schema.js';
import { LinkTokens } from './link-tokens.js';

/**
 * Email verification (sign-in spec): every account proves its email address
 * through a single-use link before it can sign in.
 */
@Injectable()
export class EmailVerificationService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly config: AppConfig,
    private readonly linkTokens: LinkTokens,
    private readonly emailSender: EmailSender,
    private readonly logger: AppLogger,
  ) {}

  /**
   * Emails a fresh verification link to an account. Throws
   * `EmailSentRecentlyError` within a minute of the last one, and
   * `EmailCouldNotBeSentError` when the email service is down. In both cases
   * the account stays as it was.
   */
  async sendLink(account: { readonly id: number; readonly email: string }): Promise<void> {
    const token = await this.linkTokens.issue('verify-email', account.id, VERIFICATION_LINK_HOURS);
    try {
      await this.emailSender.send(verificationEmail(account.email, this.config.appUrl, token));
    } catch (error) {
      await this.linkTokens.withdraw('verify-email', token);
      this.logger.error('verification_email_not_sent', error, { accountId: account.id });
      throw new EmailCouldNotBeSentError();
    }
    this.logger.event('verification_email_sent', { accountId: account.id });
  }

  /**
   * Sends the link again to whoever asks with their email address. It never
   * says whether it did: an address with no account, one already verified, a
   * second request within a minute and an email that could not be sent all end
   * the same way, so the answer cannot be used to find out who has an account
   * (SEC-8).
   */
  async resend(email: string): Promise<void> {
    const [account] = await this.db
      .select({ id: accounts.id, email: accounts.email, emailVerified: accounts.emailVerified })
      .from(accounts)
      .where(eq(accounts.email, email))
      .limit(1);
    if (account !== undefined && !account.emailVerified) {
      // Not waited for, because a slower answer would give the account away.
      void this.sendLinkUnattended(account);
    }
  }

  /** Never throws, because nobody is waiting for it. What went wrong is in the log. */
  private async sendLinkUnattended(account: {
    readonly id: number;
    readonly email: string;
  }): Promise<void> {
    try {
      await this.sendLink(account);
    } catch (error) {
      if (error instanceof EmailSentRecentlyError) {
        this.logger.event('verification_email_skipped', { accountId: account.id });
      } else if (!(error instanceof EmailCouldNotBeSentError)) {
        // `sendLink` has already logged an email that could not be sent.
        this.logger.error('verification_email_not_sent', error, { accountId: account.id });
      }
    }
  }

  /** Marks the email verified for the account the link was sent to. The link works once. */
  async verify(token: string): Promise<void> {
    const accountId = await this.linkTokens.redeem('verify-email', token, async (tx, id) => {
      await tx.update(accounts).set({ emailVerified: true }).where(eq(accounts.id, id));
      return id;
    });
    this.logger.event('email_verified', { accountId });
  }
}
