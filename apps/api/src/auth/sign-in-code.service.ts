import { randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, isNotNull, isNull, lte, or, sql } from 'drizzle-orm';
import { AppConfig } from '../config/app-config.js';
import { DATABASE, type Database } from '../database/database.js';
import { EmailSender, type EmailMessage } from '../email/email-sender.js';
import { InvalidInputError } from '../errors/app-errors.js';
import { AppLogger } from '../logging/app-logger.js';
import type { CodeStep } from './access.js';
import { AUDIT_ACTIONS, recordAccountEvent } from './audit.js';
import {
  signInCodeLockedEmail,
  signInCodeSetUpEmail,
  signInCodeTurnedOffEmail,
} from './auth-emails.js';
import { SignInCodeLockedError } from './auth-errors.js';
import { accounts, backupCodes, sessions, signInCodes, trustedBrowsers } from './auth.schema.js';
import { type Caller, isAdminAnywhere } from './caller.js';
import { HoaScope, type Transaction } from './hoa-scope.js';
import { hashLinkToken } from './link-tokens.js';
import {
  CodeVault,
  newBackupCode,
  newCodeSecret,
  setupLink,
  stepOfCode,
} from './one-time-codes.js';

/** The cookie of a browser that is not asked again. */
export const BROWSER_COOKIE = 'hoa-hub.browser';
export const TRUST_DAYS = 30;
export const BACKUP_CODE_COUNT = 8;
const WRONG_CODES_BEFORE_LOCKOUT = 5;
const LOCKOUT_MINUTES = 15;
const TOKEN_BYTES = 32;
const TOTP = /^\d{6}$/;

/** A session as the guard read it. */
export interface CodeSession {
  readonly id: number;
  readonly codePassedAt: Date | null;
}

export interface SetupStart {
  /** To type by hand. */
  readonly key: string;
  /** For the QR code. */
  readonly link: string;
}

export interface CodeStatus {
  readonly isOn: boolean;
  readonly backupCodesLeft: number;
}

/** Who is doing it, and on which session. */
export interface CodeCaller {
  readonly accountId: number;
  readonly sessionId: number;
}

type Row = typeof signInCodes.$inferSelect;
type Verdict = 'right' | 'wrong' | 'locked_now' | 'locked';

/**
 * The second step of signing in, for admins and Product Owners
 * (sign-in-code spec). A session starts without it, whether by password or by
 * Google, and opens nothing until the code of an authenticator app or a backup
 * code was typed on it.
 */
@Injectable()
export class SignInCodeService {
  private readonly vault: CodeVault;

  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly scope: HoaScope,
    private readonly config: AppConfig,
    private readonly emailSender: EmailSender,
    private readonly logger: AppLogger,
  ) {
    this.vault = new CodeVault(config.authSecret);
  }

  /**
   * What this caller still has to do. The role is the one they have now, so a
   * member who becomes an admin is asked on their next request.
   */
  async stepFor(
    session: CodeSession,
    caller: Caller,
    cookie: string | undefined,
  ): Promise<CodeStep | undefined> {
    if (!isAdminAnywhere(caller) || session.codePassedAt !== null) {
      return undefined;
    }
    const { accountId } = caller;
    if ((await this.db.$count(signInCodes, isSetUp(accountId))) === 0) {
      return 'set_up';
    }
    if (!(await this.isTrusted(accountId, browserToken(cookie)))) {
      return 'enter';
    }
    await this.pass(this.db, session.id);
    return undefined;
  }

  async status(accountId: number): Promise<CodeStatus> {
    const [set, backupCodesLeft] = await Promise.all([
      this.db.$count(signInCodes, isSetUp(accountId)),
      this.db.$count(
        backupCodes,
        and(eq(backupCodes.accountId, accountId), isNull(backupCodes.usedAt)),
      ),
    ]);
    return { isOn: set > 0, backupCodesLeft };
  }

  /**
   * Makes the key for a first phone or a new one. The old phone goes on
   * working until `finish`. Once a code is set up, moving it needs one, or a
   * password alone would be enough to replace it.
   */
  async start({ accountId, sessionId }: CodeCaller, code: string | undefined): Promise<SetupStart> {
    let secret = newCodeSecret();
    const save = async (tx: Transaction) => {
      const [row] = await tx
        .select()
        .from(signInCodes)
        .where(and(eq(signInCodes.accountId, accountId), isNotNull(signInCodes.newSecret)));
      if (row?.secret === null && row.newSecret !== null && row.newSecretSessionId === sessionId) {
        // A phone often loads the page again after a visit to the authenticator
        // app, which has this key by then. Never for another session: whoever
        // else has the password would know the key that is about to be used.
        secret = this.vault.open(row.newSecret, accountId);
        return;
      }
      const set = {
        newSecret: this.vault.seal(secret, accountId),
        newSecretSessionId: sessionId,
      };
      await tx
        .insert(signInCodes)
        .values({ accountId, ...set })
        .onConflictDoUpdate({ target: signInCodes.accountId, set });
    };
    if ((await this.status(accountId)).isOn) {
      await this.use(accountId, code ?? '', save);
    } else {
      await this.scope.runAcrossHoas(save);
    }
    const [account] = await this.db
      .select({ email: accounts.email })
      .from(accounts)
      .where(eq(accounts.id, accountId));
    // Where the app is, and not its name, so a test site and the real one can be told apart.
    const issuer = new URL(this.config.appUrl).hostname;
    return { key: secret, link: setupLink(secret, issuer, account?.email ?? '') };
  }

  /**
   * The first code of the new phone proves that it works. From here on it is
   * the only one that does, with new backup codes. Those are shown this once.
   */
  async finish({ accountId, sessionId }: CodeCaller, code: string): Promise<string[]> {
    const codes = newBackupCodes();
    const isRight = await this.scope.runAcrossHoas(async (tx) => {
      const [row] = await tx
        .select()
        .from(signInCodes)
        .where(eq(signInCodes.accountId, accountId))
        .for('update');
      const newSecret = row?.newSecret ?? null;
      if (newSecret === null) {
        return false;
      }
      const step = stepOfCode(this.vault.open(newSecret, accountId), digits(code), new Date(), 0);
      if (step === undefined) {
        return false;
      }
      await tx
        .update(signInCodes)
        .set({
          secret: newSecret,
          newSecret: null,
          newSecretSessionId: null,
          lastStep: step,
          failedCount: 0,
          lockedUntil: null,
        })
        .where(eq(signInCodes.accountId, accountId));
      await this.replaceBackupCodes(tx, accountId, codes);
      await tx.delete(trustedBrowsers).where(eq(trustedBrowsers.accountId, accountId));
      await this.pass(tx, sessionId);
      await recordAccountEvent(tx, {
        action: AUDIT_ACTIONS.signInCodeSetUp,
        accountId,
        actorAccountId: accountId,
      });
      return true;
    });
    if (!isRight) {
      throw new InvalidInputError([
        {
          field: 'code',
          message: 'That is not the code. Type the newest one that your authenticator app shows.',
        },
      ]);
    }
    this.logger.event('sign_in_code_set_up', { accountId });
    void this.tell(accountId, signInCodeSetUpEmail);
    return codes;
  }

  /**
   * Opens this session. Gives the token for the browser's cookie when it should
   * be remembered. `cookie` is what the browser sent.
   */
  async enter(
    { accountId, sessionId }: CodeCaller,
    code: string,
    remember: boolean,
    cookie: string | undefined,
  ): Promise<string | undefined> {
    const token = remember ? randomBytes(TOKEN_BYTES).toString('base64url') : undefined;
    await this.use(accountId, code, async (tx) => {
      await this.pass(tx, sessionId);
      if (token !== undefined) {
        await this.trust(tx, accountId, { token, tokenBefore: browserToken(cookie) });
      }
    });
    this.logger.event('sign_in_code_passed', { accountId });
    return token;
  }

  /** The codes before stop working. */
  async renewBackupCodes(accountId: number, code: string): Promise<string[]> {
    const codes = newBackupCodes();
    await this.use(accountId, code, (tx) => this.replaceBackupCodes(tx, accountId, codes));
    this.logger.event('backup_codes_renewed', { accountId });
    return codes;
  }

  /**
   * For an admin who lost their phone and their backup codes. They are signed
   * out everywhere and set up a new code when they sign in again. It never
   * lets anyone in without a code.
   */
  async turnOff(caller: Caller, email: string): Promise<void> {
    const accountId = await this.scope.runAcrossHoas(async (tx) => {
      const [found] = await tx
        .select({ id: accounts.id })
        .from(accounts)
        .innerJoin(
          signInCodes,
          and(eq(signInCodes.accountId, accounts.id), isNotNull(signInCodes.secret)),
        )
        .where(eq(accounts.email, email));
      if (found === undefined) {
        throw new InvalidInputError([
          { field: 'email', message: 'Nobody with that email has a sign-in code.' },
        ]);
      }
      if (found.id === caller.accountId) {
        // Or a phone left unlocked would be enough to take the account over.
        throw new InvalidInputError([
          {
            field: 'email',
            message: 'This is your own. Move it to a new phone on your account page instead.',
          },
        ]);
      }
      await forgetSignInCode(tx, found.id);
      await tx.delete(sessions).where(eq(sessions.accountId, found.id));
      await recordAccountEvent(tx, {
        action: AUDIT_ACTIONS.signInCodeTurnedOff,
        accountId: found.id,
        actorAccountId: caller.accountId,
      });
      return found.id;
    });
    this.logger.event('sign_in_code_turned_off', { accountId, by: caller.accountId });
    void this.tell(accountId, signInCodeTurnedOffEmail);
  }

  /**
   * Checks a code, uses it up and does `work` in the same transaction. For
   * what needs a code each time, such as adding a Product Owner, too. Tries
   * on one account wait for each other here, so however many arrive at once,
   * five wrong ones lock it.
   */
  async use(
    accountId: number,
    code: string,
    work: (tx: Transaction) => Promise<void>,
  ): Promise<void> {
    const verdict = await this.scope.runAcrossHoas(async (tx): Promise<Verdict> => {
      const [row] = await tx
        .select()
        .from(signInCodes)
        .where(eq(signInCodes.accountId, accountId))
        .for('update');
      const now = new Date();
      if (row === undefined) {
        return 'wrong';
      }
      if (row.lockedUntil !== null && row.lockedUntil > now) {
        return 'locked';
      }
      if (await this.isRight(tx, row, code, now)) {
        await tx
          .update(signInCodes)
          .set({ failedCount: 0, lockedUntil: null })
          .where(eq(signInCodes.id, row.id));
        await work(tx);
        return 'right';
      }
      // A lockout that has ended starts the count again.
      const failedCount = (row.lockedUntil === null ? row.failedCount : 0) + 1;
      const isLocked = failedCount >= WRONG_CODES_BEFORE_LOCKOUT;
      await tx
        .update(signInCodes)
        .set({
          failedCount,
          lockedUntil: isLocked ? new Date(now.getTime() + LOCKOUT_MINUTES * 60_000) : null,
        })
        .where(eq(signInCodes.id, row.id));
      if (isLocked) {
        await recordAccountEvent(tx, {
          action: AUDIT_ACTIONS.signInCodeLocked,
          accountId,
          actorAccountId: null,
        });
      }
      return isLocked ? 'locked_now' : 'wrong';
    });
    if (verdict === 'right') {
      return;
    }
    // The reason only, never what was typed.
    this.logger.warn('sign_in_code_refused', { accountId, reason: verdict });
    if (verdict === 'locked_now') {
      void this.tell(accountId, signInCodeLockedEmail);
    }
    if (verdict !== 'wrong') {
      throw new SignInCodeLockedError();
    }
    throw new InvalidInputError([
      { field: 'code', message: 'That code is wrong or was used already. Try the newest one.' },
    ]);
  }

  /** Six digits are of the authenticator app. Anything else can only be a backup code. */
  private async isRight(tx: Transaction, row: Row, code: string, now: Date): Promise<boolean> {
    const typed = digits(code);
    if (TOTP.test(typed)) {
      const step =
        row.secret === null
          ? undefined
          : stepOfCode(this.vault.open(row.secret, row.accountId), typed, now, row.lastStep);
      if (step === undefined) {
        return false;
      }
      await tx.update(signInCodes).set({ lastStep: step }).where(eq(signInCodes.id, row.id));
      return true;
    }
    const used = await tx
      .update(backupCodes)
      .set({ usedAt: now })
      .where(
        and(
          eq(backupCodes.accountId, row.accountId),
          eq(backupCodes.codeHash, this.vault.hashBackupCode(typed, row.accountId)),
          isNull(backupCodes.usedAt),
        ),
      )
      .returning({ id: backupCodes.id });
    return used.length > 0;
  }

  private async replaceBackupCodes(
    tx: Transaction,
    accountId: number,
    codes: readonly string[],
  ): Promise<void> {
    await tx.delete(backupCodes).where(eq(backupCodes.accountId, accountId));
    await tx.insert(backupCodes).values(
      codes.map((code) => ({
        accountId,
        codeHash: this.vault.hashBackupCode(digits(code), accountId),
      })),
    );
  }

  private async pass(db: Pick<Database, 'update'>, sessionId: number): Promise<void> {
    await db.update(sessions).set({ codePassedAt: new Date() }).where(eq(sessions.id, sessionId));
  }

  /**
   * A browser has one cookie, and several admins can share it. Whoever it
   * remembered before moves to the new token, each until their own 30 days
   * end. The token is always a new one, so nobody who knew the old one is
   * trusted from here on.
   */
  private async trust(
    tx: Transaction,
    accountId: number,
    { token, tokenBefore }: { readonly token: string; readonly tokenBefore: string | undefined },
  ): Promise<void> {
    const tokenHash = hashLinkToken(token);
    const isOld = lte(trustedBrowsers.expiresAt, sql`now()`);
    if (tokenBefore === undefined) {
      await tx.delete(trustedBrowsers).where(and(eq(trustedBrowsers.accountId, accountId), isOld));
    } else {
      const isThisBrowser = eq(trustedBrowsers.tokenHash, hashLinkToken(tokenBefore));
      await tx
        .delete(trustedBrowsers)
        .where(and(eq(trustedBrowsers.accountId, accountId), or(isOld, isThisBrowser)));
      await tx.update(trustedBrowsers).set({ tokenHash }).where(isThisBrowser);
    }
    await tx.insert(trustedBrowsers).values({
      accountId,
      tokenHash,
      expiresAt: sql`now() + make_interval(days => ${TRUST_DAYS})`,
    });
  }

  private async isTrusted(accountId: number, token: string | undefined): Promise<boolean> {
    if (token === undefined) {
      return false;
    }
    const found = await this.db.$count(
      trustedBrowsers,
      and(
        eq(trustedBrowsers.accountId, accountId),
        eq(trustedBrowsers.tokenHash, hashLinkToken(token)),
        gt(trustedBrowsers.expiresAt, sql`now()`),
      ),
    );
    return found > 0;
  }

  /** Never throws. What was done stands, with or without the email. */
  private async tell(accountId: number, emailFor: (to: string) => EmailMessage): Promise<void> {
    try {
      const [account] = await this.db
        .select({ email: accounts.email })
        .from(accounts)
        .where(eq(accounts.id, accountId));
      if (account !== undefined) {
        await this.emailSender.send(emailFor(account.email));
      }
    } catch {
      // The id only, never the address (SEC-13).
      this.logger.warn('sign_in_code_email_not_sent', { accountId });
    }
  }
}

/** Deletes everything about someone's sign-in code. */
export async function forgetSignInCode(tx: Transaction, accountId: number): Promise<void> {
  await tx.delete(backupCodes).where(eq(backupCodes.accountId, accountId));
  await tx.delete(trustedBrowsers).where(eq(trustedBrowsers.accountId, accountId));
  await tx.delete(signInCodes).where(eq(signInCodes.accountId, accountId));
}

function isSetUp(accountId: number) {
  return and(eq(signInCodes.accountId, accountId), isNotNull(signInCodes.secret));
}

/** As it is shown: `7KQ2-M9XT`. */
function newBackupCodes(): string[] {
  return Array.from({ length: BACKUP_CODE_COUNT }, newBackupCode).map(
    (code) => `${code.slice(0, 4)}-${code.slice(4)}`,
  );
}

/** What was typed, without the spaces and dashes that people add. */
function digits(code: string): string {
  return code.replaceAll(/[\s-]/g, '').toUpperCase();
}

function browserToken(cookie: string | undefined): string | undefined {
  const start = `${BROWSER_COOKIE}=`;
  return cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(start))
    ?.slice(start.length);
}
