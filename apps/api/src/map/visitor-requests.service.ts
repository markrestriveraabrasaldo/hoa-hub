import { Inject, Injectable } from '@nestjs/common';
import { eq, lt, sql } from 'drizzle-orm';
import type { Transaction } from '../auth/hoa-scope.js';
import { hashLinkToken } from '../auth/link-tokens.js';
import { networkHash } from '../auth/network-address.js';
import { AppConfig } from '../config/app-config.js';
import { DATABASE, type Database } from '../database/database.js';
import { TooManyVisitorRequestsError } from './map-errors.js';
import { mapVisitorRequests } from './map.schema.js';

const REQUESTS_PER_MINUTE = 30;

/** Counts what visitors ask for with a link, the map and the pass together (design Decision 9). */
@Injectable()
export class VisitorRequestsService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly config: AppConfig,
  ) {}

  /** Refuses the 31st request in a minute, from one network address or for one link. */
  async count(token: string, address: string): Promise<void> {
    await this.db.transaction((tx) =>
      countRequest(tx, hashLinkToken(token), networkHash(address, this.config.authSecret)),
    );
  }
}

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
