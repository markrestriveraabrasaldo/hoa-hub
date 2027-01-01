import { Inject, Injectable } from '@nestjs/common';
import { and, eq, ne } from 'drizzle-orm';
import { DATABASE, type Database } from '../database/database.js';
import { AppLogger } from '../logging/app-logger.js';
import { AUDIT_ACTIONS, recordAccountEvent } from './audit.js';
import { WrongCurrentPasswordError } from './auth-errors.js';
import { accounts, sessions } from './auth.schema.js';
import { HoaScope } from './hoa-scope.js';
import { findPasswordHash, savePasswordHash } from './password-credential.js';
import { hashPassword, verifyPassword } from './password-hashing.js';
import { type NewPassword, PasswordSteps } from './password-steps.js';
import { SignInLockout } from './sign-in-lockout.js';

/** Lets a signed-in person choose a new password (sign-in spec, "Session limits"). */
@Injectable()
export class PasswordChangeService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly scope: HoaScope,
    private readonly lockout: SignInLockout,
    private readonly steps: PasswordSteps,
    private readonly logger: AppLogger,
  ) {}

  /**
   * Changes the password and ends every other session of the account, in one
   * transaction. The session that asked goes on.
   *
   * The current password is needed, so a phone left unlocked is not enough
   * to take the account over. Wrong tries count towards the same lockout as
   * at sign-in, or this would be a way around it.
   */
  async change(
    { accountId, deviceAddress }: NewPassword,
    sessionId: number,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    await this.checkCurrentPassword(accountId, currentPassword);
    const passwordHash = await hashPassword(newPassword);
    // Across HOAs: each HOA the person is in gets its own entry in the audit trail.
    await this.scope.runAcrossHoas(async (tx) => {
      await savePasswordHash(tx, accountId, passwordHash);
      await tx
        .delete(sessions)
        .where(and(eq(sessions.accountId, accountId), ne(sessions.id, sessionId)));
      await this.steps.run(tx, { accountId, deviceAddress });
      await recordAccountEvent(tx, {
        action: AUDIT_ACTIONS.passwordChanged,
        accountId,
        actorAccountId: accountId,
      });
    });
    this.logger.event('password_changed', { accountId });
  }

  private async checkCurrentPassword(accountId: number, password: string): Promise<void> {
    const [account] = await this.db
      .select({ email: accounts.email })
      .from(accounts)
      .where(eq(accounts.id, accountId))
      .limit(1);
    const passwordTry =
      account === undefined ? 'no_account' : await this.lockout.begin(account.email);
    if (account === undefined || typeof passwordTry === 'string') {
      throw new WrongCurrentPasswordError();
    }

    // An account that only uses Google has no password to match. Its owner
    // sets a first one through "forgot password".
    const storedHash = await findPasswordHash(this.db, accountId);
    if (storedHash === undefined || !(await verifyPassword(storedHash, password))) {
      await this.lockout.passwordWasWrong(passwordTry, account.email);
      throw new WrongCurrentPasswordError();
    }
    await this.lockout.passwordWasRight(passwordTry);
  }
}
