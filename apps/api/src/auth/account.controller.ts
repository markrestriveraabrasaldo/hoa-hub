import { Controller, Get } from '@nestjs/common';
import { Allow, CurrentCaller } from './access.js';
import { AccountService, type OwnAccount } from './account.service.js';
import type { Caller } from './caller.js';

@Controller('auth/account')
export class AccountController {
  constructor(private readonly account: AccountService) {}

  /** Only ever the caller's own account: whose it is comes from the session. */
  @Allow('signed_in')
  @Get()
  own(@CurrentCaller() caller: Caller): Promise<OwnAccount> {
    return this.account.own(caller.accountId);
  }
}
