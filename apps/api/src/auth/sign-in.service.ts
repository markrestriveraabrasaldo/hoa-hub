import { Inject, Injectable } from '@nestjs/common';
import { isAPIError } from 'better-auth/api';
import { AppLogger } from '../logging/app-logger.js';
import {
  AccessEndedError,
  EmailNotVerifiedError,
  WrongEmailOrPasswordError,
} from './auth-errors.js';
import { ACCESS_ENDED, AUTH, type Auth } from './auth.js';
import { hashPassword } from './password-hashing.js';
import { SignInLockout } from './sign-in-lockout.js';

/** The `Set-Cookie` values to pass on to the browser, unchanged. */
export type SessionCookies = readonly string[];

@Injectable()
export class SignInService {
  constructor(
    @Inject(AUTH) private readonly auth: Auth,
    private readonly lockout: SignInLockout,
    private readonly logger: AppLogger,
  ) {}

  /**
   * Signs in with email and password (sign-in spec). On success a session
   * exists on the server and the cookies that point to it are returned. A
   * wrong password, an unknown email and a locked-out account all fail the
   * same way, in the same time.
   */
  async signIn(email: string, password: string): Promise<SessionCookies> {
    const begun = await this.lockout.begin(email);
    if (begun === 'locked_out') {
      // The password is not checked, not even a right one. The same work is
      // done anyway, so the answer takes as long as a wrong password does.
      await hashPassword(password);
      this.logger.warn('sign_in_failed', { reason: 'locked_out' });
      throw new WrongEmailOrPasswordError();
    }
    const passwordTry = begun === 'no_account' ? undefined : begun;

    let cookies: SessionCookies;
    try {
      const { headers } = await this.auth.api.signInEmail({
        body: { email, password },
        returnHeaders: true,
      });
      cookies = headers.getSetCookie();
    } catch (error) {
      const code = isAPIError(error) ? error.body?.code : undefined;
      if (code === undefined) {
        throw error;
      }
      // The reason only. Never the email or the password (SEC-13).
      this.logger.warn('sign_in_failed', { reason: code.toLowerCase() });
      // These two refusals come only after the password matched.
      const passwordMatched = code === 'EMAIL_NOT_VERIFIED' || code === ACCESS_ENDED;
      if (passwordTry !== undefined) {
        await (passwordMatched
          ? this.lockout.passwordWasRight(passwordTry)
          : this.lockout.passwordWasWrong(passwordTry, email));
      }
      if (code === 'EMAIL_NOT_VERIFIED') {
        throw new EmailNotVerifiedError();
      }
      if (code === ACCESS_ENDED) {
        throw new AccessEndedError();
      }
      throw new WrongEmailOrPasswordError();
    }

    if (passwordTry !== undefined) {
      await this.lockout.passwordWasRight(passwordTry);
    }
    return cookies;
  }

  /** Ends the session on the server and returns the cookies that clear it in the browser. */
  async signOut(cookie: string): Promise<SessionCookies> {
    const { headers } = await this.auth.api.signOut({
      headers: new Headers({ cookie }),
      returnHeaders: true,
    });
    return headers.getSetCookie();
  }
}
