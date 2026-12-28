import { Inject, Injectable } from '@nestjs/common';
import { eq, lt, sql } from 'drizzle-orm';
import { hashLinkToken } from '../auth/link-tokens.js';
import type { Transaction } from '../auth/hoa-scope.js';
import { networkHash } from '../auth/network-address.js';
import { AppConfig } from '../config/app-config.js';
import { DATABASE, type Database } from '../database/database.js';
import { TooManyVisitorRequestsError, VisitorLinkExpiredError } from './map-errors.js';
import { MapVisitorAccess } from './map-visitor-access.js';
import { mapVisitorRequests } from './map.schema.js';
import { PublishedMapService, type VisitorMap } from './published-map.service.js';

const REQUESTS_PER_MINUTE = 30;

/** The map a visitor's link opens, without signing in (design Decision 9). */
@Injectable()
export class VisitorMapService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly access: MapVisitorAccess,
    private readonly published: PublishedMapService,
    private readonly config: AppConfig,
  ) {}

  /** Expired, tampered with or made up: every link that does not work gets the same answer. */
  async open(token: string, address: string): Promise<{ map: VisitorMap | null }> {
    await this.db.transaction((tx) =>
      countRequest(tx, hashLinkToken(token), networkHash(address, this.config.authSecret)),
    );
    const pass = await this.access.check(token);
    if (pass === null || pass.expiresAt.getTime() <= Date.now()) {
      throw new VisitorLinkExpiredError();
    }
    return { map: await this.published.viewForVisitor(pass) };
  }
}

/** Refuses the 31st request in a minute, from one network address or for one link. */
async function countRequest(tx: Transaction, token: string, network: string): Promise<void> {
  // Requests from one address, and for one link, queue here, so many at once cannot slip past
  // the count. Always in this order, so that two requests never wait for each other.
  for (const hash of [network, token]) {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${hash}, 0))`);
  }
  await tx
    .delete(mapVisitorRequests)
    .where(lt(mapVisitorRequests.createdAt, sql`now() - interval '1 minute'`));
  const fromNetwork = await tx.$count(
    mapVisitorRequests,
    eq(mapVisitorRequests.networkHash, network),
  );
  const forToken = await tx.$count(mapVisitorRequests, eq(mapVisitorRequests.tokenHash, token));
  if (Math.max(fromNetwork, forToken) >= REQUESTS_PER_MINUTE) {
    throw new TooManyVisitorRequestsError();
  }
  await tx.insert(mapVisitorRequests).values({ networkHash: network, tokenHash: token });
}
