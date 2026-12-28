import { createHmac, hkdfSync, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { AppConfig } from '../config/app-config.js';

/** What opens a pass: the token in its link and QR code, and the code a guard can type instead. */
export interface PassCodePair {
  readonly linkToken: string;
  readonly backupCode: string;
}

const SECRET_BYTES = 16;
const BACKUP_CODE_LENGTH = 8;
/** 32 characters without the look-alikes 0, O, 1 and I, so five random bits pick one. */
const BACKUP_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/**
 * The codes of passes (add-gate-pass, Decision 4). Both are random and say
 * nothing about the visitor or the lot.
 *
 * A pass keeps a random seed, and its codes are worked out from that seed and
 * a secret that is not in the database. So its creator can open the pass again
 * and share it, while a copy of the database holds no code that works. The
 * hashes need the secret too: a backup code is short enough to find from a
 * plain hash by trying them all.
 */
@Injectable()
export class PassCodes {
  private readonly key: Buffer;

  constructor(config: AppConfig) {
    // Its own key, so these codes and the session cookies never share one.
    this.key = Buffer.from(hkdfSync('sha256', config.authSecret, '', 'hoa-hub pass codes', 32));
  }

  newSeed(): string {
    return randomBytes(SECRET_BYTES).toString('base64url');
  }

  codesFor(seed: string): PassCodePair {
    const letters = this.sign('backup-code', seed).subarray(0, BACKUP_CODE_LENGTH);
    return {
      linkToken: this.sign('link-token', seed).subarray(0, SECRET_BYTES).toString('base64url'),
      backupCode: Array.from(letters, (byte) => BACKUP_ALPHABET.charAt(byte % 32)).join(''),
    };
  }

  /** What is stored to find a pass by its code. */
  hash(code: string): string {
    return this.sign('stored-hash', code).toString('hex');
  }

  private sign(purpose: string, text: string): Buffer {
    return createHmac('sha256', this.key).update(`${purpose}:${text}`).digest();
  }
}
