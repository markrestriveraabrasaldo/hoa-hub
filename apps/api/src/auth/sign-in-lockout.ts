import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull, lte, ne, or, sql } from 'drizzle-orm';
import { DATABASE, type Database } from '../database/database.js';
import { EmailSender } from '../email/email-sender.js';
import { AppLogger } from '../logging/app-logger.js';
import { lockoutAlertEmail } from './auth-emails.js';
import { accounts, auditEntries, memberships } from './auth.schema.js';
import { HoaScope } from './hoa-scope.js';

/** Wrong passwords in a row that lock password sign-in (sign-in spec, "Lockout"). */
export const WRONG_PASSWORDS_BEFORE_LOCKOUT = 5;
/** How long password sign-in stays blocked. */
export const LOCKOUT_MINUTES = 15;

/** The action name of a lockout in the audit trail. */
export const ACCOUNT_LOCKED_OUT = 'account_locked_out';

/** One password try on an account that exists and is not locked out. */
export interface PasswordTry {
  readonly accountId: number;
  /** Wrong passwords in a row, counting this try as wrong until it proves right. */
  readonly count: number;
}

/**
 * Counts wrong passwords and locks password sign-in after five in a row
 * (design Decision 4).
 *
 * A try is counted before its password is checked, in one statement. So
 * however many tries arrive at the same moment, only five passwords are ever
 * checked before the lockout, and the fifth try locks the account while it is
 * still being checked. A try that proves right takes its count back.
 */
@Injectable()
export class SignInLockout {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly scope: HoaScope,
    private readonly emailSender: EmailSender,
    private readonly logger: AppLogger,
  ) {}

  /**
   * Call before checking a password. Gives the try to pass on to
   * `passwordWasRight` or `passwordWasWrong`, or says why there is none.
   * When it says `locked_out`, the password must not be checked at all.
   */
  async begin(email: string): Promise<PasswordTry | 'locked_out' | 'no_account'> {
    // A lockout that has ended starts the count again from this try.
    const countWithThisTry = sql<number>`CASE WHEN ${accounts.lockedUntil} IS NULL THEN ${accounts.failedSignInCount} + 1 ELSE 1 END`;
    const [counted] = await this.db
      .update(accounts)
      .set({
        failedSignInCount: countWithThisTry,
        lockedUntil: sql`CASE WHEN ${countWithThisTry} >= ${WRONG_PASSWORDS_BEFORE_LOCKOUT} THEN now() + make_interval(mins => ${LOCKOUT_MINUTES}) ELSE NULL END`,
      })
      .where(
        and(
          eq(accounts.email, email),
          or(isNull(accounts.lockedUntil), lte(accounts.lockedUntil, sql`now()`)),
        ),
      )
      .returning({ accountId: accounts.id, count: accounts.failedSignInCount });
    if (counted !== undefined) {
      return counted;
    }

    const [account] = await this.db
      .select({ id: accounts.id })
      .from(accounts)
      .where(eq(accounts.email, email))
      .limit(1);
    return account === undefined ? 'no_account' : 'locked_out';
  }

  /** The password matched: the count of wrong passwords starts again from zero. */
  async passwordWasRight(passwordTry: PasswordTry): Promise<void> {
    await this.db
      .update(accounts)
      .set({ failedSignInCount: 0, lockedUntil: null })
      // Only if nothing was tried since. A slow right try must not lift a
      // lockout that later wrong tries have earned.
      .where(
        and(
          eq(accounts.id, passwordTry.accountId),
          eq(accounts.failedSignInCount, passwordTry.count),
        ),
      );
  }

  /**
   * The password did not match. On the fifth wrong try in a row the lockout,
   * which `begin` already put in place, is recorded in the audit trail and
   * the owner is told by email.
   */
  async passwordWasWrong(passwordTry: PasswordTry, email: string): Promise<void> {
    if (passwordTry.count < WRONG_PASSWORDS_BEFORE_LOCKOUT) {
      return;
    }
    const { accountId } = passwordTry;

    // Not about one HOA: nobody is signed in, and the account's HOA is what is being looked up.
    await this.scope.runAcrossHoas(async (tx) => {
      const [membership] = await tx
        .select({ hoaId: memberships.hoaId })
        .from(memberships)
        .where(and(eq(memberships.accountId, accountId), ne(memberships.status, 'removed')))
        .limit(1);
      await tx.insert(auditEntries).values({
        // Empty for an account with no HOA, such as a Product Owner's.
        hoaId: membership?.hoaId ?? null,
        // Nobody signed in caused it.
        actorAccountId: null,
        action: ACCOUNT_LOCKED_OUT,
        targetType: 'account',
        targetId: accountId,
      });
    });
    this.logger.warn(ACCOUNT_LOCKED_OUT, { accountId });

    // Not waited for. The answer to a wrong password must take the same time
    // whether or not an email goes out, or the wait would give the account away.
    void this.tellOwner(accountId, email);
  }

  private async tellOwner(accountId: number, email: string): Promise<void> {
    try {
      await this.emailSender.send(lockoutAlertEmail(email));
    } catch {
      // The lockout stands either way. The id only, never the address (SEC-13).
      this.logger.warn('lockout_alert_not_sent', { accountId });
    }
  }
}
