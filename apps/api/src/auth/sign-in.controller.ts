import type { ServerResponse } from 'node:http';
import { Body, Controller, Get, Headers, HttpCode, Post, Res } from '@nestjs/common';
import { z } from 'zod';
import {
  AboutTheAccount,
  Allow,
  BeforeCode,
  type CodeStep,
  CurrentCaller,
  CurrentCodeStep,
  Public,
} from './access.js';
import { emailSchema } from './auth-input.js';
import type { EstateRole, HoaRole } from './auth.schema.js';
import type { Caller } from './caller.js';
import type { HoaFeature } from './hoa-features.js';
import { MAX_PASSWORD_LENGTH } from './password-rules.js';
import { type OwnPlace, PlacesService } from './places.service.js';
import { SignInService } from './sign-in.service.js';

const signInSchema = z.strictObject({
  email: emailSchema,
  // Only that there is one. The rules for a new password are not hinted at here.
  password: z.string().min(1, 'Enter your password.').max(MAX_PASSWORD_LENGTH),
});
type SignInInput = z.infer<typeof signInSchema>;

/** Where this device gets notifications, so that they end with the session. */
const signOutSchema = z
  .strictObject({ deviceAddress: z.string().min(1).max(2000).optional() })
  .optional();
type SignOutInput = z.infer<typeof signOutSchema>;

/** What the PWA needs to pick the first page: who the caller is to this app, and no more. */
export interface MeResponse {
  readonly isProductOwner: boolean;
  /** Empty for a Product Owner, an estate's admins and guards, and until an HOA Admin approves the person. */
  readonly membership: {
    readonly hoaId: number;
    readonly hoaName: string;
    readonly role: HoaRole;
    /** What is on in the HOA. What is off is hidden, so the app is not told of it. */
    readonly features: readonly HoaFeature[];
  } | null;
  /** Only for the admins and guards of an estate. */
  readonly estate: { readonly estateName: string; readonly role: EstateRole } | null;
  /** The caller's own HOAs, to change between. Nothing while they still have to type their sign-in code. */
  readonly places: readonly OwnPlace[];
  /** What an admin still has to do before anything else opens. Empty for everyone else. */
  readonly codeStep: CodeStep | null;
}

@Controller('auth')
export class SignInController {
  constructor(
    private readonly signInService: SignInService,
    private readonly places: PlacesService,
  ) {}

  /**
   * The session travels in an HTTP-only cookie and nowhere else: nothing in
   * the answer or the address holds it (WEB-11).
   */
  @Public()
  @Post('sign-in')
  @HttpCode(204)
  async signIn(
    @Body({ schema: signInSchema }) body: SignInInput,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const cookies = await this.signInService.signIn(body.email, body.password);
    response.setHeader('Set-Cookie', cookies);
  }

  /** Also from an old tab, whichever HOA that one shows. */
  @Allow('signed_in')
  @AboutTheAccount()
  @BeforeCode()
  @Post('sign-out')
  @HttpCode(204)
  async signOut(
    @CurrentCaller() { accountId }: Caller,
    @Headers('cookie') cookie: string,
    @Body({ schema: signOutSchema }) body: SignOutInput,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const cookies = await this.signInService.signOut(cookie, accountId, body?.deviceAddress);
    response.setHeader('Set-Cookie', cookies);
  }

  /** How the app finds out which HOA is open, so it never depends on the one the page shows. */
  @Allow('signed_in')
  @AboutTheAccount()
  @BeforeCode()
  @Get('me')
  async me(
    @CurrentCaller() caller: Caller,
    @CurrentCodeStep() codeStep: CodeStep | undefined,
  ): Promise<MeResponse> {
    const { membership, estateMembership } = caller;
    return {
      isProductOwner: caller.isProductOwner,
      membership:
        membership === undefined
          ? null
          : {
              hoaId: membership.hoaId,
              hoaName: membership.hoaName,
              role: membership.role,
              features: membership.features,
            },
      estate:
        estateMembership === undefined
          ? null
          : { estateName: estateMembership.estateName, role: estateMembership.role },
      places: codeStep === undefined ? await this.places.own(caller) : [],
      codeStep: codeStep ?? null,
    };
  }
}
