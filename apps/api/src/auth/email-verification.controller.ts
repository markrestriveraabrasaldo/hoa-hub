import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { z } from 'zod';
import { Public } from './access.js';
import { emailSchema, linkTokenSchema } from './auth-input.js';
import { EmailVerificationService } from './email-verification.service.js';

const verifySchema = z.strictObject({ token: linkTokenSchema });
type VerifyInput = z.infer<typeof verifySchema>;

const resendSchema = z.strictObject({ email: emailSchema });
type ResendInput = z.infer<typeof resendSchema>;

/** Both routes are for people who cannot sign in yet, so both are public. */
@Controller('auth/verify-email')
export class EmailVerificationController {
  constructor(private readonly emailVerification: EmailVerificationService) {}

  /** The page the emailed link opens sends the link's token here. */
  @Public()
  @Post()
  @HttpCode(204)
  async verify(@Body({ schema: verifySchema }) body: VerifyInput): Promise<void> {
    await this.emailVerification.verify(body.token);
  }

  @Public()
  @Post('resend')
  @HttpCode(204)
  async resend(@Body({ schema: resendSchema }) body: ResendInput): Promise<void> {
    await this.emailVerification.resend(body.email);
  }
}
