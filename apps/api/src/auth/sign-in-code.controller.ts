import type { ServerResponse } from 'node:http';
import { Body, Controller, Get, HttpCode, Post, Res } from '@nestjs/common';
import { z } from 'zod';
import { AppConfig } from '../config/app-config.js';
import {
  Allow,
  BeforeCode,
  type CodeStep,
  CurrentCaller,
  CurrentCodeStep,
  CurrentSessionId,
} from './access.js';
import { SignInCodeNeededError } from './auth-errors.js';
import { emailSchema } from './auth-input.js';
import type { Caller } from './caller.js';
import {
  BROWSER_COOKIE,
  type CodeStatus,
  type SetupStart,
  SignInCodeService,
  TRUST_DAYS,
} from './sign-in-code.service.js';

const code = z.string().trim().min(1, 'Type the code.').max(20, 'That code is too long.');
const codeSchema = z.strictObject({ code });
const startSchema = z.strictObject({ code: code.optional() });
const enterSchema = z.strictObject({ code, remember: z.boolean() });
const turnOffSchema = z.strictObject({ email: emailSchema });

/** Only ever the caller's own code, except where a Product Owner turns one off. */
@Controller('auth/sign-in-code')
export class SignInCodeController {
  constructor(
    private readonly signInCodes: SignInCodeService,
    private readonly config: AppConfig,
  ) {}

  @Allow('hoa_admin', 'estate_admin', 'product_owner')
  @Get()
  status(@CurrentCaller() caller: Caller): Promise<CodeStatus> {
    return this.signInCodes.status(caller.accountId);
  }

  /** Needs a code when one is set up already. */
  @Allow('hoa_admin', 'estate_admin', 'product_owner')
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

  @Allow('hoa_admin', 'estate_admin', 'product_owner')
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

  @Allow('hoa_admin', 'estate_admin', 'product_owner')
  @BeforeCode()
  @Post('enter')
  @HttpCode(204)
  async enter(
    @CurrentCaller() { accountId }: Caller,
    @CurrentSessionId() sessionId: number,
    @Body({ schema: enterSchema }) body: z.infer<typeof enterSchema>,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const token = await this.signInCodes.enter({ accountId, sessionId }, body.code, body.remember);
    if (token !== undefined) {
      // Kept from scripts and from other sites, like the session itself.
      const secure = this.config.appUrl.startsWith('https:') ? '; Secure' : '';
      response.setHeader(
        'Set-Cookie',
        `${BROWSER_COOKIE}=${token}; Path=/api; Max-Age=${String(TRUST_DAYS * 24 * 60 * 60)}; HttpOnly; SameSite=Lax${secure}`,
      );
    }
  }

  @Allow('hoa_admin', 'estate_admin', 'product_owner')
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
