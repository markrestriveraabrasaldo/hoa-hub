import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AppConfig } from '../config/app-config.js';
import { DATABASE, type Database } from '../database/database.js';
import { AccessGuard } from './access.guard.js';
import { AccountController } from './account.controller.js';
import { AccountService } from './account.service.js';
import { AreasController } from './areas.controller.js';
import { AreasService } from './areas.service.js';
import { AuditTrailController } from './audit-trail.controller.js';
import { AuditTrailService } from './audit-trail.service.js';
import { AUTH, createAuth } from './auth.js';
import { CallerService } from './caller.js';
import { EmailVerificationController } from './email-verification.controller.js';
import { EmailVerificationService } from './email-verification.service.js';
import { GoogleSignInController } from './google-sign-in.controller.js';
import { GoogleSignInService } from './google-sign-in.service.js';
import { HoaContactController } from './hoa-contact.controller.js';
import { HoaContactService } from './hoa-contact.service.js';
import { HoaScope } from './hoa-scope.js';
import { HoasController } from './hoas.controller.js';
import { HoasService } from './hoas.service.js';
import { InvitesController } from './invites.controller.js';
import { InvitesService } from './invites.service.js';
import { JoinLinksController, OwnJoinLinkController } from './join-links.controller.js';
import { JoinLinksService } from './join-links.service.js';
import { LeavingService } from './leaving.service.js';
import { LinkTokens } from './link-tokens.js';
import { LotsController } from './lots.controller.js';
import { LotsService } from './lots.service.js';
import { MemberRequestsController } from './member-requests.controller.js';
import { MemberRequestsService } from './member-requests.service.js';
import { MemberSignUpService } from './member-sign-up.service.js';
import { MembersController } from './members.controller.js';
import { MembersService } from './members.service.js';
import { PasswordChangeController } from './password-change.controller.js';
import { PasswordChangeService } from './password-change.service.js';
import { PasswordResetController } from './password-reset.controller.js';
import { PasswordResetService } from './password-reset.service.js';
import { NewThings } from './new-things.js';
import { PlacesController } from './places.controller.js';
import { PlacesService } from './places.service.js';
import { ProductOwnersController } from './product-owners.controller.js';
import { ProductOwnersService } from './product-owners.service.js';
import { PasswordSteps } from './password-steps.js';
import { RemovalSteps } from './removal-steps.js';
import { RequestDeadlinesService } from './request-deadlines.service.js';
import { SessionLimits } from './session-limits.js';
import { SignInCodeController } from './sign-in-code.controller.js';
import { SignInCodeService } from './sign-in-code.service.js';
import { SignInController } from './sign-in.controller.js';
import { SignInLockout } from './sign-in-lockout.js';
import { SignInService } from './sign-in.service.js';
import { SignOutSteps } from './sign-out-steps.js';
import { SupportController } from './support.controller.js';
import { SupportService } from './support.service.js';

/** The add-auth module: accounts, sign-in, memberships and the audit trail. */
@Module({
  controllers: [
    SignInController,
    PlacesController,
    AccountController,
    SignInCodeController,
    EmailVerificationController,
    PasswordResetController,
    PasswordChangeController,
    GoogleSignInController,
    HoasController,
    HoaContactController,
    AreasController,
    InvitesController,
    LotsController,
    JoinLinksController,
    OwnJoinLinkController,
    MemberRequestsController,
    MembersController,
    SupportController,
    ProductOwnersController,
    AuditTrailController,
  ],
  providers: [
    {
      provide: AUTH,
      inject: [DATABASE, AppConfig],
      useFactory: (db: Database, config: AppConfig) => createAuth(db, config),
    },
    HoaScope,
    CallerService,
    SignInLockout,
    LinkTokens,
    EmailVerificationService,
    PasswordResetService,
    AccountService,
    PasswordChangeService,
    GoogleSignInService,
    SessionLimits,
    SignInCodeService,
    SignInService,
    HoasService,
    HoaContactService,
    AreasService,
    InvitesService,
    LotsService,
    JoinLinksService,
    MemberSignUpService,
    MemberRequestsService,
    MembersService,
    LeavingService,
    PasswordSteps,
    RemovalSteps,
    NewThings,
    SignOutSteps,
    PlacesService,
    SupportService,
    ProductOwnersService,
    AuditTrailService,
    RequestDeadlinesService,
    // In front of every route in the app, not only this module's (API-8).
    { provide: APP_GUARD, useClass: AccessGuard },
  ],
  exports: [AUTH, HoaScope, NewThings, PasswordSteps, RemovalSteps, SignOutSteps],
})
export class AuthModule {}
