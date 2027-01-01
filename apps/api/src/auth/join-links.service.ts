import { Injectable } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { AppConfig } from '../config/app-config.js';
import { AppLogger } from '../logging/app-logger.js';
import { JoinLinkNotValidError } from './auth-errors.js';
import type { Page } from './auth-input.js';
import { hoas } from './auth.schema.js';
import type { Caller } from './caller.js';
import { type HoaData, HoaScope } from './hoa-scope.js';
import { hasLots, lotForSignUp, type LotSearch, type LotView, searchLots } from './lots.service.js';

/** The address residents open to join an HOA. */
export function joinLink(appUrl: string, joinCode: string): string {
  return `${appUrl}/join/${joinCode}`;
}

/** What the page of a join link shows before anyone signs in. */
export interface JoinPage {
  /** So that the page knows an HOA that the person is in already. It is no secret and opens nothing. */
  readonly hoaId: number;
  readonly hoaName: string;
  readonly hasLots: boolean;
}

/**
 * An HOA's join link, for the admin who hands it out, and for someone who
 * opens it before they have an account. That person sees the HOA's name and
 * its lots, and nothing else.
 */
@Injectable()
export class JoinLinksService {
  constructor(
    private readonly scope: HoaScope,
    private readonly config: AppConfig,
    private readonly logger: AppLogger,
  ) {}

  /** The link of the caller's own HOA. */
  current(caller: Caller): Promise<string> {
    return this.scope.runFor(caller, async ({ tx, hoaId }) => {
      const [hoa] = await tx
        .select({ joinCode: hoas.joinCode })
        .from(hoas)
        .where(eq(hoas.id, hoaId));
      return this.linkOf(hoa);
    });
  }

  /** Gives the caller's HOA a new link. The old one stops working at once. */
  async replace(caller: Caller): Promise<string> {
    const link = await this.scope.runFor(caller, async ({ tx, hoaId }) => {
      const [hoa] = await tx
        .update(hoas)
        .set({ joinCode: sql`DEFAULT` })
        .where(eq(hoas.id, hoaId))
        .returning({ joinCode: hoas.joinCode });
      return this.linkOf(hoa);
    });
    this.logger.event('join_link_replaced', {
      accountId: caller.accountId,
      hoaId: caller.membership?.hoaId,
    });
    return link;
  }

  /** Throws unless the link works and this lot is on its HOA's list. */
  async checkLot(joinCode: string, lotId: number): Promise<void> {
    await this.inHoaOf(joinCode, (data) => lotForSignUp(data, lotId));
  }

  open(joinCode: string): Promise<JoinPage> {
    return this.inHoaOf(joinCode, async (data, hoaName) => ({
      hoaId: data.hoaId,
      hoaName,
      hasLots: await hasLots(data),
    }));
  }

  searchLots(joinCode: string, query: LotSearch): Promise<Page<LotView>> {
    return this.inHoaOf(joinCode, (data) => searchLots(data, query));
  }

  private linkOf(hoa: { readonly joinCode: string } | undefined): string {
    if (hoa === undefined) {
      throw new Error("The caller's HOA does not exist.");
    }
    return joinLink(this.config.appUrl, hoa.joinCode);
  }

  /** Opens the scope of the HOA the link belongs to. The link is all that names the HOA. */
  private async inHoaOf<T>(
    joinCode: string,
    work: (data: HoaData, hoaName: string) => Promise<T>,
  ): Promise<T> {
    // Across HOAs for this one lookup: nobody is signed in yet.
    const [hoa] = await this.scope.runAcrossHoas((tx) =>
      tx
        .select({ id: hoas.id, name: hoas.name })
        .from(hoas)
        .where(eq(hoas.joinCode, joinCode))
        .limit(1),
    );
    if (hoa === undefined) {
      throw new JoinLinkNotValidError();
    }
    return this.scope.run(hoa.id, (data) => work(data, hoa.name));
  }
}
