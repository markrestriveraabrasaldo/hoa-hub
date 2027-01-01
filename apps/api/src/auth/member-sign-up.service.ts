import { Injectable } from '@nestjs/common';
import { AppConfig } from '../config/app-config.js';
import { EmailSender } from '../email/email-sender.js';
import { AppLogger } from '../logging/app-logger.js';
import { emailHasAccountEmail } from './auth-emails.js';
import { EmailCouldNotBeSentError, EmailSentRecentlyError } from './auth-errors.js';
import type { HomeInput } from './auth-input.js';
import type { Caller } from './caller.js';
import { EmailVerificationService } from './email-verification.service.js';
import { type GoogleStart, GoogleSignInService } from './google-sign-in.service.js';
import { HoaScope } from './hoa-scope.js';
import { JoinLinksService } from './join-links.service.js';
import { requestToJoin, requestToJoinAnother, type SecondJoinRequest } from './join-request.js';
import { LinkTokens } from './link-tokens.js';
import { networkHash } from './network-address.js';
import { hashPassword } from './password-hashing.js';

/** What the sign-up form holds. */
export interface SignUpForm extends HomeInput {
  readonly name: string;
  readonly email: string;
  readonly password: string;
}

/** Residents signing up through their HOA's join link (membership spec). */
@Injectable()
export class MemberSignUpService {
  constructor(
    private readonly scope: HoaScope,
    private readonly config: AppConfig,
    private readonly joinLinks: JoinLinksService,
    private readonly verification: EmailVerificationService,
    private readonly google: GoogleSignInService,
    private readonly linkTokens: LinkTokens,
    private readonly emailSender: EmailSender,
    private readonly logger: AppLogger,
  ) {}

  /**
   * Makes the account and its pending request, then emails the link that
   * verifies the address.
   *
   * An email that already has an account gets no second one. The page gives
   * the same answer either way, and the owner of the address is told by email
   * (SEC-8). Both ways send one email, so both fail the same way when the
   * email service is down.
   */
  async withPassword(joinCode: string, form: SignUpForm, address: string): Promise<void> {
    const { name, email, password, ...home } = form;
    // Always done, so an email that has an account is not answered sooner.
    const passwordHash = await hashPassword(password);
    // Across HOAs: nobody is signed in, and the join link is what names the HOA.
    const { outcome, accountId, hoaId } = await this.scope.runAcrossHoas((tx) =>
      requestToJoin(
        tx,
        { ...home, joinCode, networkHash: this.networkHash(address) },
        { name, email, passwordHash },
      ),
    );
    this.logger.event(outcome === 'requested' ? 'join_requested' : 'join_requested_again', {
      accountId,
      hoaId,
      with: 'password',
    });

    try {
      await (outcome === 'requested'
        ? this.verification.sendLink({ id: accountId, email })
        : this.tellOwner({ id: accountId, email }));
    } catch (error) {
      // The form was sent twice, and the first email is on its way.
      if (!(error instanceof EmailSentRecentlyError)) {
        throw error;
      }
    }
  }

  /**
   * A signed-in person asks to join another HOA. Their account has the name,
   * the email and the phone, which the admins there see.
   */
  async another(
    { accountId }: Caller,
    request: Omit<SecondJoinRequest, 'networkHash'>,
    address: string,
  ): Promise<void> {
    // Across HOAs: the join link names the HOA, and it is not the one that is open.
    const { hoaId } = await this.scope.runAcrossHoas((tx) =>
      requestToJoinAnother(tx, { ...request, networkHash: this.networkHash(address) }, accountId),
    );
    this.logger.event('join_requested', { accountId, hoaId, with: 'account' });
  }

  /** Checks the link and the lot now, so a mistake shows before the trip to Google. */
  async startGoogle(joinCode: string, home: HomeInput, address: string): Promise<GoogleStart> {
    await this.joinLinks.checkLot(joinCode, home.lotId);
    return this.google.start({
      lotId: home.lotId,
      residency: home.residency,
      phone: home.phone,
      joinCode,
      networkHash: this.networkHash(address),
    });
  }

  private async tellOwner(account: { readonly id: number; readonly email: string }): Promise<void> {
    // Only for the limit of one email a minute. The email holds no secret.
    const token = await this.linkTokens.issue('email-has-account', account.id, 1);
    try {
      await this.emailSender.send(emailHasAccountEmail(account.email, this.config.appUrl));
    } catch (error) {
      await this.linkTokens.withdraw('email-has-account', token);
      this.logger.error('email_has_account_email_not_sent', error, { accountId: account.id });
      throw new EmailCouldNotBeSentError();
    }
  }

  private networkHash(address: string): string {
    return networkHash(address, this.config.authSecret);
  }
}
