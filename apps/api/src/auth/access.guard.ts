import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AppConfig } from '../config/app-config.js';
import { ForbiddenError, NotFoundError, UnauthenticatedError } from '../errors/app-errors.js';
import { AppLogger } from '../logging/app-logger.js';
import {
  ABOUT_THE_ACCOUNT,
  type Access,
  ACCESS_RULE,
  type AccessRule,
  BEFORE_CODE,
  FROM_ANY_SITE,
  NEEDED_FEATURES,
  type RequestWithCaller,
} from './access.js';
import { FeatureOffError, OtherHoaOpenError, SignInCodeNeededError } from './auth-errors.js';
import { AUTH, type Auth } from './auth.js';
import { type Caller, CallerService, isAdminAnywhere } from './caller.js';
import type { HoaFeature } from './hoa-features.js';
import { type CodeSession, SignInCodeService } from './sign-in-code.service.js';
import { type LiveSession, SessionLimits } from './session-limits.js';

/**
 * Stands in front of every route (API-8, SEC-1, design Decision 3). A route
 * is refused unless it says who may call it and the caller is one of them.
 * Who the caller is comes from the session cookie and the database, and from
 * nothing else in the request (API-9). A request that changes data must also
 * come from the app's own address, so another site cannot act with a
 * signed-in person's cookie (SEC-6).
 */
@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(AUTH) private readonly auth: Auth,
    private readonly callers: CallerService,
    private readonly sessionLimits: SessionLimits,
    private readonly signInCodes: SignInCodeService,
    private readonly logger: AppLogger,
    private readonly config: AppConfig,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const rule = this.reflector.getAllAndOverride<AccessRule | undefined>(ACCESS_RULE, [
      context.getHandler(),
      context.getClass(),
    ]);
    const request = context.switchToHttp().getRequest<RequestWithCaller>();
    const route = `${context.getClass().name}.${context.getHandler().name}`;
    const fromAnySite =
      rule === 'public' &&
      this.reflector.get<true | undefined>(FROM_ANY_SITE, context.getHandler()) === true;
    if (changesData(request) && !fromAnySite && request.headers.origin !== this.config.appUrl) {
      // A request that changes something must come from our own pages (SEC-6).
      this.logger.warn('request_from_another_site_refused', { route });
      throw new ForbiddenError();
    }
    if (rule === 'public') {
      return true;
    }

    const session = await this.sessionFromCookie(request);
    const caller =
      session === undefined ? undefined : await this.callers.resolve(session.accountId, session.id);
    if (
      session === undefined ||
      caller === undefined ||
      !(await this.sessionLimits.allow(session, caller))
    ) {
      throw new UnauthenticatedError();
    }

    const codeStep = await this.signInCodes.stepFor(session, caller, request.headers.cookie);
    const isBeforeCode =
      this.reflector.getAllAndOverride<true | undefined>(BEFORE_CODE, [
        context.getHandler(),
        context.getClass(),
      ]) ?? false;
    if (codeStep !== undefined && !isBeforeCode) {
      // Before anything about roles, so that a stolen password learns nothing.
      throw new SignInCodeNeededError();
    }

    const isAboutTheAccount =
      this.reflector.getAllAndOverride<true | undefined>(ABOUT_THE_ACCOUNT, [
        context.getHandler(),
        context.getClass(),
      ]) ?? false;
    if (!isAboutTheAccount && showsAnotherHoa(request, caller)) {
      // Before the role too: in the other HOA they may have another one.
      throw new OtherHoaOpenError();
    }

    if (rule === undefined) {
      // A developer forgot to say who the route is for. Closed until they do.
      this.logger.warn('route_without_access_rule', { route });
      throw new ForbiddenError();
    }
    if (!rule.some((access) => has(caller, access))) {
      this.logger.warn('access_refused', {
        route,
        accountId: caller.accountId,
        hoaId: caller.membership?.hoaId,
        estateId: caller.estateMembership?.estateId,
      });
      // To an estate, nothing of an HOA exists (estates spec, "Estate Admin tries to see an HOA's members").
      const isClosedToEstates = !rule.includes('estate_admin') && !rule.includes('estate_security');
      throw caller.estateMembership !== undefined && isClosedToEstates
        ? new NotFoundError()
        : new ForbiddenError();
    }

    const { membership } = caller;
    if (membership !== undefined) {
      const needed =
        this.reflector.getAllAndOverride<readonly HoaFeature[] | undefined>(NEEDED_FEATURES, [
          context.getHandler(),
          context.getClass(),
        ]) ?? [];
      if (!needed.every((feature) => membership.features.includes(feature))) {
        throw new FeatureOffError();
      }
    }

    request.caller = caller;
    request.sessionId = session.id;
    request.codeStep = codeStep;
    return true;
  }

  /** The session the cookie points to and its account, if it is still alive on the server. */
  private async sessionFromCookie(
    request: RequestWithCaller,
  ): Promise<(LiveSession & CodeSession & { readonly accountId: number }) | undefined> {
    const { cookie } = request.headers;
    if (cookie === undefined) {
      return undefined;
    }
    // Only the cookie is passed on. No other header can say who the caller is.
    const found = await this.auth.api.getSession({ headers: new Headers({ cookie }) });
    if (found === null) {
      return undefined;
    }
    return {
      id: Number(found.session.id),
      updatedAt: found.session.updatedAt,
      codePassedAt: found.session.codePassedAt ?? null,
      accountId: Number(found.user.id),
    };
  }
}

function has(caller: Caller, access: Access): boolean {
  if (access === 'signed_in') {
    return true;
  }
  if (access === 'product_owner') {
    return caller.isProductOwner;
  }
  if (access === 'admin_anywhere') {
    return isAdminAnywhere(caller);
  }
  if (access === 'estate_admin') {
    return caller.estateMembership?.role === 'estate_admin';
  }
  if (access === 'estate_security') {
    return caller.estateMembership?.role === 'security';
  }
  // What is left is an HOA role, which only an active membership gives.
  return caller.membership?.role === access;
}

/** The header in which the app says which HOA the page shows. Only ever compared, never used to choose. */
export const PAGE_HOA_HEADER = 'x-page-hoa';

/**
 * Whether the page that sent this shows another HOA than the one that is open
 * (add-second-hoa, Decision 3). Someone who could have another one open has to
 * say it before anything is changed. With one HOA it can only be about that one.
 */
function showsAnotherHoa(
  request: RequestWithCaller,
  { membership, activePlaces }: Caller,
): boolean {
  const shown = request.headers[PAGE_HOA_HEADER];
  return shown === undefined
    ? activePlaces > 1 && changesData(request)
    : shown !== String(membership?.hoaId);
}

const READ_ONLY_METHODS: ReadonlySet<string> = new Set(['GET', 'HEAD', 'OPTIONS']);

function changesData(request: RequestWithCaller): boolean {
  return !READ_ONLY_METHODS.has(request.method ?? '');
}
