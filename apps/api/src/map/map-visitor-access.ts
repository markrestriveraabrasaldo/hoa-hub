import { Injectable } from '@nestjs/common';

/** What a visitor's link lets them see: the way from one gate to one lot, until it expires. */
export interface VisitorPass {
  readonly hoaId: number;
  readonly lotId: number;
  /** The gates that let this visitor in, by name. The map starts at the one it has. */
  readonly gateNames: readonly string[];
  readonly expiresAt: Date;
}

/** The pass of this token, or nothing when there is none. It never logs the token. */
export type FindVisitorPass = (token: string) => Promise<VisitorPass | null>;

/**
 * Says what the token in a visitor's link stands for (design Decision 9). This
 * is the only thing the visitor view asks of gate passes, which put their
 * answer here in `onModuleInit`. Until then no link is a good one.
 */
@Injectable()
export class MapVisitorAccess {
  private find: FindVisitorPass = () => Promise.resolve(null);

  use(find: FindVisitorPass): void {
    this.find = find;
  }

  check(token: string): Promise<VisitorPass | null> {
    return this.find(token);
  }
}
