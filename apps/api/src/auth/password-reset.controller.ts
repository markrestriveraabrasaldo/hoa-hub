import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { z } from 'zod';
import { Public } from './access.js';
import { emailSchema, linkTokenSchema, newPasswordSchema } from './auth-input.js';
import { PasswordResetService } from './password-reset.service.js';

const requestSchema = z.strictObject({ email: emailSchema });
type RequestInput = z.infer<typeof requestSchema>;

const checkSchema = z.strictObject({ token: linkTokenSchema });
type CheckInput = z.infer<typeof checkSchema>;

const resetSchema = z.strictObject({ token: linkTokenSchema, password: newPasswordSchema });
type ResetInput = z.infer<typeof resetSchema>;

/** These routes are for people who cannot sign in, so all are public. */
@Controller('auth/password-reset')
export class PasswordResetController {
  constructor(private readonly passwordReset: PasswordResetService) {}

  /**
   * Always answers the same way. The PWA then says "If this email has an
   * account, we sent a link", whoever asked.
   */
  @Public()
  @Post('request')
  @HttpCode(204)
  async request(@Body({ schema: requestSchema }) body: RequestInput): Promise<void> {
    await this.passwordReset.request(body.email);
  }

  /** Asked when the link is opened, before anyone types a password. In the body, so no log has the token. */
  @Public()
  @Post('check')
  @HttpCode(204)
  async check(@Body({ schema: checkSchema }) body: CheckInput): Promise<void> {
    await this.passwordReset.checkLink(body.token);
  }

  /**
   * The link's token decides whose password is set. Who is signed in, if
   * anyone, plays no part.
   */
  @Public()
  @Post()
  @HttpCode(204)
  async reset(@Body({ schema: resetSchema }) body: ResetInput): Promise<void> {
    await this.passwordReset.reset(body.token, body.password);
  }
}
