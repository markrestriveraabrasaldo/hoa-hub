import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { z } from 'zod';
import { AboutTheAccount, Allow, CurrentCaller, CurrentSessionId } from './access.js';
import { newPasswordSchema } from './auth-input.js';
import type { Caller } from './caller.js';
import { PasswordChangeService } from './password-change.service.js';
import { MAX_PASSWORD_LENGTH } from './password-rules.js';

const changeSchema = z.strictObject({
  currentPassword: z.string().min(1, 'Enter your current password.').max(MAX_PASSWORD_LENGTH),
  newPassword: newPasswordSchema,
  // Where this device gets notifications, so that it stays on when the others are turned off.
  deviceAddress: z.string().min(1).max(2000).optional(),
});
type ChangeInput = z.infer<typeof changeSchema>;

@Controller('auth/password')
export class PasswordChangeController {
  constructor(private readonly passwordChange: PasswordChangeService) {}

  /** Only ever the caller's own password: whose it is comes from the session. */
  @Allow('signed_in')
  @AboutTheAccount()
  @Post('change')
  @HttpCode(204)
  async change(
    @CurrentCaller() caller: Caller,
    @CurrentSessionId() sessionId: number,
    @Body({ schema: changeSchema }) body: ChangeInput,
  ): Promise<void> {
    await this.passwordChange.change(
      { accountId: caller.accountId, deviceAddress: body.deviceAddress },
      sessionId,
      body.currentPassword,
      body.newPassword,
    );
  }
}
