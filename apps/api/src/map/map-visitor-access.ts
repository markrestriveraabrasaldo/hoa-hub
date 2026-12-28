import { Injectable } from '@nestjs/common';

/** What a visitor's link lets them see: the way from one gate to one lot, until it expires. */
export interface VisitorPass {
  readonly hoaId: number;
  readonly lotId: number;
  /** The key of the gate on the map, which stays the same from one published version to the next. */
  readonly gateKey: string;
  readonly expiresAt: Date;
}

/**
 * Says what the token in a visitor's link stands for (design Decision 9). This
 * is the only thing the visitor view asks of gate passes, and the add-gate-pass
 * change provides the real one. Never log the token.
 */
export abstract class MapVisitorAccess {
  /** The pass of this token, or nothing when there is none. */
  abstract check(token: string): Promise<VisitorPass | null>;
}

/** Keeps the visitor view switched off until gate passes exist: no link is a good one. */
@Injectable()
export class NoVisitorAccess extends MapVisitorAccess {
  check(): Promise<null> {
    return Promise.resolve(null);
  }
}
