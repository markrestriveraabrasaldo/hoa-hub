import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DATABASE, type Database } from '../database/database.js';
import { AppLogger } from '../logging/app-logger.js';
import { sessions } from './auth.schema.js';
import { type Caller, isAdminAnywhere } from './caller.js';

/** Every session ends this long after the sign-in (sign-in spec, "Session limits"). */
export const SESSION_DAYS = 30;
/** An HOA Admin, Estate Admin or Product Owner is also signed out after this long without a request. */
export const ADMIN_IDLE_HOURS = 12;

/** Activity is written down at most this often, so a busy page is not one write per request. */
const RECORD_ACTIVITY_EVERY_MS = 60_000;
const ADMIN_IDLE_MS = ADMIN_IDLE_HOURS * 60 * 60 * 1000;

/** A session as the guard read it. `updatedAt` holds the time of its last recorded activity. */
export interface LiveSession {
  readonly id: number;
  readonly updatedAt: Date;
  /** Only an admin ever types a sign-in code. */
  readonly codePassedAt: Date | null;
}

/**
 * The idle limit for admins (design Decision 6). The 30-day limit needs no
 * code here: the auth library sets it as the session's expiry at sign-in,
 * and nothing moves it.
 */
@Injectable()
export class SessionLimits {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly logger: AppLogger,
  ) {}

  /**
   * Call on every signed-in request. True when the session may go on, and the
   * request then counts as activity. False when an admin was idle too long:
   * the session is deleted and the caller must sign in again.
   *
   * The role is the caller's role now, not at sign-in, so a member who
   * becomes an admin gets the shorter limit on their next request. Someone who
   * stops being one keeps it until they sign in again (second-hoa spec, "Not
   * an admin any more").
   */
  async allow(session: LiveSession, caller: Caller): Promise<boolean> {
    const idleMs = Date.now() - session.updatedAt.getTime();
    const wasAdmin = session.codePassedAt !== null;
    if ((wasAdmin || isAdminAnywhere(caller)) && idleMs > ADMIN_IDLE_MS) {
      await this.db.delete(sessions).where(eq(sessions.id, session.id));
      this.logger.event('session_ended_idle', { accountId: caller.accountId });
      return false;
    }
    if (idleMs > RECORD_ACTIVITY_EVERY_MS) {
      await this.db
        .update(sessions)
        .set({ updatedAt: new Date() })
        .where(eq(sessions.id, session.id));
    }
    return true;
  }
}
