import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { AppConfig } from '../config/app-config.js';
import { DATABASE, type Database } from '../database/database.js';
import { EmailSender } from '../email/email-sender.js';
import { AppLogger } from '../logging/app-logger.js';
import { VERIFICATION_LINK_HOURS, verificationEmail } from './auth-emails.js';
import { EmailCouldNotBeSentError } from './auth-errors.js';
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
   * Sends the link again to whoever asks with their email address. Quietly
   * does nothing for an address with no account or one already verified, so
   * the answer does not confirm who has an account (SEC-8).
   */
  async resend(email: string): Promise<void> {
    const [account] = await this.db
      .select({ id: accounts.id, email: accounts.email, emailVerified: accounts.emailVerified })
      .from(accounts)
      .where(eq(accounts.email, email))
      .limit(1);
    if (account === undefined || account.emailVerified) {
      return;
    }
    await this.sendLink(account);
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
