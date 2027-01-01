import { Injectable } from '@nestjs/common';
import { and, eq, gt, isNull, lt, sql } from 'drizzle-orm';
import { hoas, memberships } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import { HoaScope, type Transaction } from '../auth/hoa-scope.js';
import { networkHash } from '../auth/network-address.js';
import { AppConfig } from '../config/app-config.js';
import { ForbiddenError } from '../errors/app-errors.js';
import { AppLogger } from '../logging/app-logger.js';
import { LinkNotWorkingError, TooManyLinkTriesError } from './announcement-errors.js';
import { announcementLinkTries } from './announcements.schema.js';
import { StopLinks } from './stop-links.js';

/** More wrong links than this in the time below, and the address is refused (SEC-15). */
const WRONG_LINKS_ALLOWED = 10;
const WINDOW_MINUTES = 10;
const REFUSED_FOR_MS = 10 * 60 * 1000;

/** What the page of a link shows before anything is pressed. */
export interface LinkView {
  readonly hoaName: string;
  readonly isStopped: boolean;
}

/**
 * Whether a person gets the emails of Important announcements (design
 * Decision 13). The link in an email can only stop them. Only the signed-in
 * person can turn them on again, and nobody else is ever shown the choice.
 */
@Injectable()
export class EmailChoiceService {
  constructor(
    private readonly scope: HoaScope,
    private readonly stopLinks: StopLinks,
    private readonly config: AppConfig,
    private readonly logger: AppLogger,
  ) {}

  /** What the link is for. It changes nothing, so a program that only opens links stops nothing. */
  async look(token: string, address: string, now = new Date()): Promise<LinkView> {
    const found = await this.find(token, address, now);
    return { hoaName: found.hoaName, isStopped: found.isStopped };
  }

  /** Stops the emails of the person the link was made for. Pressed again, they stay stopped. */
  async stop(token: string, address: string, now = new Date()): Promise<LinkView> {
    const { membershipId, hoaId, hoaName } = await this.find(token, address, now);
    await this.scope.run(hoaId, (data) =>
      data.tx
        .update(memberships)
        .set({ announcementEmailsOff: true })
        .where(data.owns(memberships, eq(memberships.id, membershipId))),
    );
    this.logger.event('announcement_emails_stopped', { membershipId, by: 'link' });
    return { hoaName, isStopped: true };
  }

  /** The caller's own choice. */
  own(caller: Caller): Promise<{ isOn: boolean }> {
    const membershipId = ownMembership(caller);
    return this.scope.runFor(caller, async (data) => {
      const { announcementEmailsOff } = await data.get(memberships, membershipId);
      return { isOn: !announcementEmailsOff };
    });
  }

  /** The caller turns their own emails on or off. */
  async setOwn(caller: Caller, isOn: boolean): Promise<void> {
    const membershipId = ownMembership(caller);
    await this.scope.runFor(caller, (data) =>
      data.tx
        .update(memberships)
        .set({ announcementEmailsOff: !isOn })
        .where(data.owns(memberships, eq(memberships.id, membershipId))),
    );
    this.logger.event(isOn ? 'announcement_emails_wanted' : 'announcement_emails_stopped', {
      membershipId,
      by: 'account',
    });
  }

  /**
   * The membership of a link. A wrong token counts against the network address
   * it came from, and an address that is refused gets no answer about any
   * token, also not about a right one.
   */
  private async find(
    token: string,
    address: string,
    now: Date,
  ): Promise<LinkView & { readonly membershipId: number; readonly hoaId: number }> {
    const network = networkHash(address, this.config.authSecret);
    const membershipId = this.stopLinks.membershipOf(token);
    // Across HOAs, because the link is all that names the HOA.
    const found = await this.scope.runAcrossHoas(async (tx) => {
      // Requests from one address queue here, so many at once cannot slip past the count.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${network}, 1))`);
      if (await isRefused(tx, network, now)) {
        return 'refused';
      }
      const membership =
        membershipId === undefined ? undefined : await membershipOf(tx, membershipId);
      if (membership === undefined) {
        await countWrongLink(tx, network, now);
      }
      return membership;
    });
    if (found === 'refused') {
      this.logger.warn('announcement_link_refused');
      throw new TooManyLinkTriesError();
    }
    if (found === undefined) {
      this.logger.warn('announcement_link_wrong');
      throw new LinkNotWorkingError();
    }
    return found;
  }
}

async function isRefused(tx: Transaction, network: string, now: Date): Promise<boolean> {
  const refused = await tx.$count(
    announcementLinkTries,
    and(
      eq(announcementLinkTries.networkHash, network),
      gt(announcementLinkTries.refusedUntil, now),
    ),
  );
  return refused > 0;
}

/** Remembers a wrong link. The one that goes over the limit starts the 10 minutes in which the address is refused. */
async function countWrongLink(tx: Transaction, network: string, now: Date): Promise<void> {
  const windowStart = new Date(now.getTime() - WINDOW_MINUTES * 60 * 1000);
  // What is too old to count for anyone, so the table stays small.
  await tx
    .delete(announcementLinkTries)
    .where(
      and(
        lt(announcementLinkTries.createdAt, windowStart),
        sql`coalesce(${announcementLinkTries.refusedUntil} < ${now}, true)`,
      ),
    );
  const before = await tx.$count(
    announcementLinkTries,
    and(eq(announcementLinkTries.networkHash, network), isNull(announcementLinkTries.refusedUntil)),
  );
  await tx.insert(announcementLinkTries).values({
    networkHash: network,
    createdAt: now,
    refusedUntil:
      before + 1 > WRONG_LINKS_ALLOWED ? new Date(now.getTime() + REFUSED_FOR_MS) : null,
  });
}

/** Only a place in an HOA has announcements. */
async function membershipOf(tx: Transaction, membershipId: number) {
  const [membership] = await tx
    .select({
      membershipId: memberships.id,
      hoaId: hoas.id,
      hoaName: hoas.name,
      isStopped: memberships.announcementEmailsOff,
    })
    .from(memberships)
    .innerJoin(hoas, eq(hoas.id, memberships.hoaId))
    .where(eq(memberships.id, membershipId));
  return membership;
}

function ownMembership({ membership }: Caller): number {
  if (membership === undefined) {
    throw new ForbiddenError();
  }
  return membership.id;
}
