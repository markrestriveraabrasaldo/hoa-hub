import { createHmac, hkdfSync, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { AppConfig } from '../config/app-config.js';

/**
 * The token in the link that stops the emails of Important announcements for
 * one membership (design Decision 13). It is not stored: the server works it
 * out again from the membership's id and a key of its own, so every email to a
 * person carries the same link, and a new server secret ends all of them.
 * Never log a token.
 */
@Injectable()
export class StopLinks {
  private readonly key: Buffer;

  constructor(config: AppConfig) {
    // Its own key, so these links and the session cookies never share one.
    this.key = Buffer.from(
      hkdfSync('sha256', config.authSecret, '', 'hoa-hub announcement emails', 32),
    );
  }

  tokenFor(membershipId: number): string {
    return `${String(membershipId)}.${this.sign(membershipId).toString('base64url')}`;
  }

  /** The membership a token was made for. Nothing for one that is changed or made up. */
  membershipOf(token: string): number | undefined {
    const [id = '', signature = '', ...more] = token.split('.');
    const membershipId = Number(id);
    if (more.length > 0 || !/^[1-9]\d{0,15}$/.test(id) || !Number.isSafeInteger(membershipId)) {
      return undefined;
    }
    const given = Buffer.from(signature, 'base64url');
    const right = this.sign(membershipId);
    // In constant time, so the answer says nothing about how much of a guess was right.
    return given.length === right.length && timingSafeEqual(given, right)
      ? membershipId
      : undefined;
  }

  private sign(membershipId: number): Buffer {
    return createHmac('sha256', this.key)
      .update(`stop-emails:${String(membershipId)}`)
      .digest();
  }
}
