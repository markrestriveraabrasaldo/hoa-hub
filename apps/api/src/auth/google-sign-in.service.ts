import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { AppConfig } from '../config/app-config.js';
import { AppLogger } from '../logging/app-logger.js';
import { GoogleUnavailableError } from './auth-errors.js';
import { ACCESS_ENDED, AUTH, type Auth, GOOGLE_EMAIL_NOT_VERIFIED, SIGN_UP_STATE } from './auth.js';
import type { JoinRequest } from './join-request.js';
import { joinLink } from './join-links.service.js';
import type { SessionCookies } from './sign-in.service.js';

/** How long to wait for Google before saying it is unavailable. */
export const GOOGLE_TIMEOUT_MS = 10_000;

/**
 * Why a Google sign-in did not go through, as a word the sign-in page turns
 * into a message. It arrives there as `/sign-in?google=<word>`, or, for
 * someone signing up, as `/join/<code>?google=<word>`.
 *
 * - `no_account`: nobody here has that email. Ask the HOA for its join link.
 * - `google_email_not_verified`: Google has not verified the email.
 * - `email_not_verified`: the account here has not verified its email yet.
 * - `access_ended`: the HOA removed this person.
 * - `has_account`: a sign-up with an email that already has an account elsewhere.
 * - `too_many_sign_ups`: more than 10 in an hour from one network address.
 * - `cancelled`: the person said no on Google's page.
 * - `unavailable`: anything else, including Google being down or slow.
 */
export type GoogleOutcome =
  | 'no_account'
  | 'google_email_not_verified'
  | 'email_not_verified'
  | 'access_ended'
  | 'has_account'
  | 'too_many_sign_ups'
  | 'cancelled'
  | 'unavailable';

/** The auth library's codes. Any code not listed here means `unavailable`. */
const OUTCOMES: ReadonlyMap<string, GoogleOutcome> = new Map<string, GoogleOutcome>([
  ['signup_disabled', 'no_account'],
  [GOOGLE_EMAIL_NOT_VERIFIED, 'google_email_not_verified'],
  // Google vouches for the email, but the account here never proved it. Linking
  // now would let whoever signed up with someone else's address into their account.
  ['account_not_linked', 'email_not_verified'],
  [ACCESS_ENDED, 'access_ended'],
  ['email_has_account', 'has_account'],
  ['too_many_sign_ups', 'too_many_sign_ups'],
  ['access_denied', 'cancelled'],
]);

/** `joinCode` is there when a sign-up failed. */
const failureBody = z.object({ code: z.string(), joinCode: z.string().optional() });

export interface GoogleStart {
  /** Google's page, for the browser to open. */
  readonly url: string;
  readonly cookies: SessionCookies;
}

export interface GoogleFinish {
  /** Where to send the browser: the app when signed in, or back to the sign-in page. */
  readonly location: string;
  readonly cookies: SessionCookies;
}

/** What Google puts in the address when it sends the browser back. */
export interface GoogleAnswer {
  readonly code?: string | undefined;
  readonly state?: string | undefined;
  readonly error?: string | undefined;
  readonly iss?: string | undefined;
}

@Injectable()
export class GoogleSignInService {
  constructor(
    @Inject(AUTH) private readonly auth: Auth,
    private readonly config: AppConfig,
    private readonly logger: AppLogger,
  ) {}

  /**
   * Starts a sign-in, or a sign-up when `signUp` says what to ask for. The
   * cookies tie Google's answer to this browser.
   */
  async start(signUp?: JoinRequest): Promise<GoogleStart> {
    if (this.config.google === undefined) {
      throw new GoogleUnavailableError();
    }
    const { headers, response } = await this.auth.api.signInSocial({
      body: {
        provider: 'google',
        callbackURL: this.homePage(),
        errorCallbackURL: signUp === undefined ? this.signInPage() : this.joinPage(signUp.joinCode),
        // Kept on the server until Google sends the browser back.
        ...(signUp === undefined ? {} : { additionalData: { [SIGN_UP_STATE]: signUp } }),
        disableRedirect: true,
      },
      returnHeaders: true,
    });
    if (response.url === undefined) {
      throw new GoogleUnavailableError();
    }
    return { url: response.url, cookies: headers.getSetCookie() };
  }

  /**
   * Google sent the browser back. Never throws for a sign-in that failed:
   * the person is on a page load, so they go back to the sign-in page, which
   * says why.
   */
  async finish(query: GoogleAnswer, cookie: string | undefined): Promise<GoogleFinish> {
    let answer: Response | undefined;
    try {
      answer = await withTimeout(
        this.auth.api.callbackOAuth({
          params: { id: 'google' },
          query,
          headers: new Headers(cookie === undefined ? {} : { cookie }),
          asResponse: true,
        }),
      );
    } catch (error) {
      this.logger.error('google_sign_in_error', error);
    }

    const cookies = answer?.headers.getSetCookie() ?? [];
    if (answer?.headers.get('location') === this.homePage()) {
      return { location: this.homePage(), cookies };
    }
    const { code, page } =
      answer === undefined ? { code: 'no_answer' } : await this.failureOf(answer);
    const outcome = OUTCOMES.get(code) ?? 'unavailable';
    this.logger.warn('google_sign_in_failed', { outcome, reason: code });
    return { location: `${page ?? this.signInPage()}?google=${outcome}`, cookies };
  }

  /**
   * The library reports a failure as a redirect with `?error=`, or as JSON
   * with a `code`. A sign-up goes back to the page it started on.
   */
  private async failureOf(answer: Response): Promise<{ code: string; page?: string }> {
    const location = answer.headers.get('location');
    if (location !== null) {
      const { origin, pathname, searchParams } = new URL(location);
      const page = `${origin}${pathname}`;
      const code = searchParams.get('error') ?? 'unknown';
      return page.startsWith(this.joinPage('')) ? { code, page } : { code };
    }
    const body = failureBody.safeParse(await answer.json().catch(() => null));
    if (!body.success) {
      return { code: 'unknown' };
    }
    const { code, joinCode } = body.data;
    return joinCode === undefined ? { code } : { code, page: this.joinPage(joinCode) };
  }

  private homePage(): string {
    return `${this.config.appUrl}/`;
  }

  private signInPage(): string {
    return `${this.config.appUrl}/sign-in`;
  }

  private joinPage(joinCode: string): string {
    return joinLink(this.config.appUrl, joinCode);
  }
}

async function withTimeout<T>(work: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error('Google took too long to answer.'));
    }, GOOGLE_TIMEOUT_MS);
  });
  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
