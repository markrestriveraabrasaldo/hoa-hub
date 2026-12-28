import { Injectable } from '@nestjs/common';
import { VisitorLinkExpiredError } from './map-errors.js';
import { MapVisitorAccess } from './map-visitor-access.js';
import { PublishedMapService, type VisitorMap } from './published-map.service.js';
import { VisitorRequestsService } from './visitor-requests.service.js';

/** The map a visitor's link opens, without signing in (design Decision 9). */
@Injectable()
export class VisitorMapService {
  constructor(
    private readonly requests: VisitorRequestsService,
    private readonly access: MapVisitorAccess,
    private readonly published: PublishedMapService,
  ) {}

  /** Expired, tampered with or made up: every link that does not work gets the same answer. */
  async open(token: string, address: string): Promise<{ map: VisitorMap | null }> {
    await this.requests.count(token, address);
    const pass = await this.access.check(token);
    if (pass === null || pass.expiresAt.getTime() <= Date.now()) {
      throw new VisitorLinkExpiredError();
    }
    return { map: await this.published.viewForVisitor(pass) };
  }
}
