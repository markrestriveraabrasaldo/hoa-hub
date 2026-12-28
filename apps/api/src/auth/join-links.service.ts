import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { JoinLinkNotValidError } from './auth-errors.js';
import type { Page } from './auth-input.js';
import { hoas } from './auth.schema.js';
import { type HoaData, HoaScope } from './hoa-scope.js';
import { hasLots, type LotSearch, type LotView, searchLots } from './lots.service.js';

/** The address residents open to join an HOA. */
export function joinLink(appUrl: string, joinCode: string): string {
  return `${appUrl}/join/${joinCode}`;
}

/** What someone who opens a join link may see before they have an account: the HOA's name and its lots. */
@Injectable()
export class JoinLinksService {
  constructor(private readonly scope: HoaScope) {}

  open(joinCode: string): Promise<{ hoaName: string; hasLots: boolean }> {
    return this.inHoaOf(joinCode, async (data, hoaName) => ({
      hoaName,
      hasLots: await hasLots(data),
    }));
  }

  searchLots(joinCode: string, query: LotSearch): Promise<Page<LotView>> {
    return this.inHoaOf(joinCode, (data) => searchLots(data, query));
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
