import type { ServerResponse } from 'node:http';
import { Body, Controller, Get, Headers, HttpCode, Post, Res } from '@nestjs/common';
import { z } from 'zod';
import { AppConfig } from '../config/app-config.js';
import {
  AboutTheAccount,
  Allow,
  BeforeCode,
  type CodeStep,
  CurrentCaller,
  CurrentCodeStep,
  CurrentSessionId,
} from './access.js';
import { SignInCodeNeededError } from './auth-errors.js';
import { emailSchema, typedCodeSchema } from './auth-input.js';
import type { Caller } from './caller.js';
import {
  BROWSER_COOKIE,
  type CodeStatus,
  type SetupStart,
  SignInCodeService,
  TRUST_DAYS,
} from './sign-in-code.service.js';

const codeSchema = z.strictObject({ code: typedCodeSchema });
const startSchema = z.strictObject({ code: typedCodeSchema.optional() });
const enterSchema = z.strictObject({ code: typedCodeSchema, remember: z.boolean() });
const turnOffSchema = z.strictObject({ email: emailSchema });

/**
 * Only ever the caller's own code, except where a Product Owner turns one off.
 * It belongs to the account, so it does not matter which HOA is open.
 */
@AboutTheAccount()
@Controller('auth/sign-in-code')
export class SignInCodeController {
  constructor(
    private readonly signInCodes: SignInCodeService,
    private readonly config: AppConfig,
  ) {}

  @Allow('admin_anywhere')
  @Get()
  status(@CurrentCaller() caller: Caller): Promise<CodeStatus> {
    return this.signInCodes.status(caller.accountId);
  }

  /** Needs a code when one is set up already. */
  @Allow('admin_anywhere')
  @BeforeCode()
  @Post('start')
  @HttpCode(200)
  start(
    @CurrentCaller() { accountId }: Caller,
    @CurrentSessionId() sessionId: number,
    @CurrentCodeStep() codeStep: CodeStep | undefined,
    @Body({ schema: startSchema }) body: z.infer<typeof startSchema>,
  ): Promise<SetupStart> {
    refuseBeforeEntering(codeStep);
    return this.signInCodes.start({ accountId, sessionId }, body.code);
  }

  @Allow('admin_anywhere')
  @BeforeCode()
  @Post('finish')
  @HttpCode(200)
  async finish(
    @CurrentCaller() { accountId }: Caller,
    @CurrentSessionId() sessionId: number,
    @CurrentCodeStep() codeStep: CodeStep | undefined,
    @Body({ schema: codeSchema }) body: z.infer<typeof codeSchema>,
  ): Promise<{ backupCodes: readonly string[] }> {
    refuseBeforeEntering(codeStep);
    return { backupCodes: await this.signInCodes.finish({ accountId, sessionId }, body.code) };
  }

  @Allow('admin_anywhere')
  @BeforeCode()
  @Post('enter')
  @HttpCode(204)
  async enter(
    @CurrentCaller() { accountId }: Caller,
    @CurrentSessionId() sessionId: number,
    @Body({ schema: enterSchema }) body: z.infer<typeof enterSchema>,
    @Headers('cookie') cookie: string | undefined,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const token = await this.signInCodes.enter(
      { accountId, sessionId },
      body.code,
      body.remember,
      cookie,
    );
    if (token !== undefined) {
      // Kept from scripts and from other sites, like the session itself.
      const secure = this.config.appUrl.startsWith('https:') ? '; Secure' : '';
      response.setHeader(
        'Set-Cookie',
        `${BROWSER_COOKIE}=${token}; Path=/api; Max-Age=${String(TRUST_DAYS * 24 * 60 * 60)}; HttpOnly; SameSite=Lax${secure}`,
      );
    }
  }

  @Allow('admin_anywhere')
  @Post('backup-codes')
  @HttpCode(200)
  async renew(
    @CurrentCaller() caller: Caller,
    @Body({ schema: codeSchema }) body: z.infer<typeof codeSchema>,
  ): Promise<{ backupCodes: readonly string[] }> {
    return { backupCodes: await this.signInCodes.renewBackupCodes(caller.accountId, body.code) };
  }

  @Allow('product_owner')
  @Post('turn-off')
  @HttpCode(204)
  async turnOff(
    @CurrentCaller() caller: Caller,
    @Body({ schema: turnOffSchema }) body: z.infer<typeof turnOffSchema>,
  ): Promise<void> {
    await this.signInCodes.turnOff(caller, body.email);
  }
}

/** Setting up is open before a first code, and never a way around one that is set up. */
function refuseBeforeEntering(codeStep: CodeStep | undefined): void {
  if (codeStep === 'enter') {
    throw new SignInCodeNeededError();
  }
}
