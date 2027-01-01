import type { IncomingMessage } from 'node:http';
import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import { UnauthenticatedError } from '../errors/app-errors.js';
import type { HoaRole } from './auth.schema.js';
import type { Caller } from './caller.js';
import type { HoaFeature } from './hoa-features.js';

/**
 * Who a route is for. The three HOA roles need an active membership with
 * that role, and the two estate roles the same in an estate: a guard of an
 * estate is `estate_security`, so a route for an HOA's guards is closed to them
 * unless it says otherwise. `product_owner` needs the Product Owner flag. `signed_in` is
 * anyone with a session, including someone still waiting for approval.
 * `admin_anywhere` is for the sign-in code alone: an admin of any HOA or estate, whichever
 * is open, and a Product Owner.
 */
export type Access =
  HoaRole | 'estate_admin' | 'estate_security' | 'product_owner' | 'admin_anywhere' | 'signed_in';

/** What the guard reads from a route: `'public'`, or the list of who may call it. */
export type AccessRule = 'public' | readonly Access[];

export const ACCESS_RULE = 'hoa-hub:access-rule';

/**
 * Says who may call a route. Every route needs this or `@Public()`: a route
 * with neither is refused for everyone (API-8).
 *
 *     @Allow('hoa_admin')
 *     @Get('members')
 */
export const Allow = (first: Access, ...others: Access[]): MethodDecorator & ClassDecorator =>
  SetMetadata<string, AccessRule>(ACCESS_RULE, [first, ...others]);

/** Marks a route that needs no sign-in, such as the sign-in page's own calls. */
export const Public = (): MethodDecorator & ClassDecorator =>
  SetMetadata<string, AccessRule>(ACCESS_RULE, 'public');

export const FROM_ANY_SITE = 'hoa-hub:from-any-site';

/**
 * For a public route that something other than our own pages must be able to
 * call, such as the one-click request of an email program, which sends no
 * `Origin`. Only for a route that acts on a secret in the request itself and
 * never on a session: the guard ignores it on a route that is not public.
 */
export const FromAnySite = (): MethodDecorator => SetMetadata(FROM_ANY_SITE, true);

export const NEEDED_FEATURES = 'hoa-hub:needed-features';

/**
 * Closes a route to everyone in an HOA that has one of these features off. A
 * route without it is always on, so every route of a feature needs it. Someone
 * who is in no HOA, such as a Product Owner or a guard of an estate, can go on.
 */
export const Needs = (
  first: HoaFeature,
  ...others: HoaFeature[]
): MethodDecorator & ClassDecorator =>
  SetMetadata<string, readonly HoaFeature[]>(NEEDED_FEATURES, [first, ...others]);

export const BEFORE_CODE = 'hoa-hub:before-code';

/**
 * Lets an admin call this route before they typed their sign-in code, such as
 * the route that takes the code. Every other route waits for it.
 */
export const BeforeCode = (): MethodDecorator & ClassDecorator => SetMetadata(BEFORE_CODE, true);

export const ABOUT_THE_ACCOUNT = 'hoa-hub:about-the-account';

/**
 * For a route that is about the account and not about the HOA that is open,
 * such as signing out (add-second-hoa, Decision 3). Every other route refuses
 * a page that shows another HOA than the one that is open. A test holds the
 * list of these, because each has to find the HOA it acts on, if any, in
 * something other than the open one.
 */
export const AboutTheAccount = (): MethodDecorator & ClassDecorator =>
  SetMetadata(ABOUT_THE_ACCOUNT, true);

/** What an admin still has to do after signing in: set up a sign-in code, or type one. */
export type CodeStep = 'set_up' | 'enter';

/** A request after the guard has worked out who is calling. */
export type RequestWithCaller = IncomingMessage & {
  caller?: Caller;
  sessionId?: number;
  codeStep?: CodeStep | undefined;
};

/**
 * The signed-in caller, for a controller method:
 * `list(@CurrentCaller() caller: Caller)`. Not available on a public route.
 */
export const CurrentCaller = createParamDecorator(
  (_: unknown, context: ExecutionContext): Caller => {
    const { caller } = context.switchToHttp().getRequest<RequestWithCaller>();
    if (caller === undefined) {
      throw new UnauthenticatedError();
    }
    return caller;
  },
);

/** The id of the session this request came in on, for work that must leave that one session alone. */
export const CurrentSessionId = createParamDecorator(
  (_: unknown, context: ExecutionContext): number => {
    const { sessionId } = context.switchToHttp().getRequest<RequestWithCaller>();
    if (sessionId === undefined) {
      throw new UnauthenticatedError();
    }
    return sessionId;
  },
);

/** What the caller still has to do about their sign-in code. Only a route with `@BeforeCode()` ever sees one. */
export const CurrentCodeStep = createParamDecorator(
  (_: unknown, context: ExecutionContext): CodeStep | undefined =>
    context.switchToHttp().getRequest<RequestWithCaller>().codeStep,
);
