import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ForbiddenError, UnauthenticatedError } from '../errors/app-errors.js';
import { AppLogger } from '../logging/app-logger.js';
import { type Access, ACCESS_RULE, type AccessRule, type RequestWithCaller } from './access.js';
import { AUTH, type Auth } from './auth.js';
import { type Caller, CallerService } from './caller.js';

/**
 * Stands in front of every route (API-8, SEC-1, design Decision 3). A route
 * is refused unless it says who may call it and the caller is one of them.
 * Who the caller is comes from the session cookie and the database, and from
 * nothing else in the request (API-9).
 */
@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(AUTH) private readonly auth: Auth,
    private readonly callers: CallerService,
    private readonly logger: AppLogger,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const rule = this.reflector.getAllAndOverride<AccessRule | undefined>(ACCESS_RULE, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (rule === 'public') {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithCaller>();
    const accountId = await this.accountIdFromSession(request);
    const caller = accountId === undefined ? undefined : await this.callers.resolve(accountId);
    if (caller === undefined) {
      throw new UnauthenticatedError();
    }

    const route = `${context.getClass().name}.${context.getHandler().name}`;
    if (rule === undefined) {
      // A developer forgot to say who the route is for. Closed until they do.
      this.logger.warn('route_without_access_rule', { route });
      throw new ForbiddenError();
    }
    if (caller.locked || !rule.some((access) => has(caller, access))) {
      this.logger.warn('access_refused', {
        route,
        accountId: caller.accountId,
        hoaId: caller.membership?.hoaId,
      });
      throw new ForbiddenError();
    }

    request.caller = caller;
    return true;
  }

  /** The account the session cookie belongs to, if the session is still alive on the server. */
  private async accountIdFromSession(request: RequestWithCaller): Promise<number | undefined> {
    const { cookie } = request.headers;
    if (cookie === undefined) {
      return undefined;
    }
    // Only the cookie is passed on. No other header can say who the caller is.
    const session = await this.auth.api.getSession({ headers: new Headers({ cookie }) });
    const accountId = Number(session?.user.id);
    return Number.isSafeInteger(accountId) ? accountId : undefined;
  }
}

function has(caller: Caller, access: Access): boolean {
  if (access === 'signed_in') {
    return true;
  }
  if (access === 'product_owner') {
    return caller.isProductOwner;
  }
  // What is left is an HOA role, which only an active membership gives.
  return caller.membership?.role === access;
}
