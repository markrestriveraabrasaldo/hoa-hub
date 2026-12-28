import { Inject, Injectable } from '@nestjs/common';
import { isAPIError } from 'better-auth/api';
import { AppLogger } from '../logging/app-logger.js';
import {
  AccessEndedError,
  EmailNotVerifiedError,
  WrongEmailOrPasswordError,
} from './auth-errors.js';
import { ACCESS_ENDED, AUTH, type Auth } from './auth.js';

/** The `Set-Cookie` values to pass on to the browser, unchanged. */
export type SessionCookies = readonly string[];

@Injectable()
export class SignInService {
  constructor(
    @Inject(AUTH) private readonly auth: Auth,
    private readonly logger: AppLogger,
  ) {}

  /**
   * Signs in with email and password (sign-in spec). On success a session
   * exists on the server and the cookies that point to it are returned. A
   * wrong password and an unknown email fail the same way, in the same time.
   */
  async signIn(email: string, password: string): Promise<SessionCookies> {
    try {
      const { headers } = await this.auth.api.signInEmail({
        body: { email, password },
        returnHeaders: true,
      });
      return headers.getSetCookie();
    } catch (error) {
      const code = isAPIError(error) ? error.body?.code : undefined;
      if (code === undefined) {
        throw error;
      }
      // The reason only. Never the email or the password (SEC-13).
      this.logger.warn('sign_in_failed', { reason: code.toLowerCase() });
      if (code === 'EMAIL_NOT_VERIFIED') {
        throw new EmailNotVerifiedError();
      }
      if (code === ACCESS_ENDED) {
        throw new AccessEndedError();
      }
      throw new WrongEmailOrPasswordError();
    }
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
