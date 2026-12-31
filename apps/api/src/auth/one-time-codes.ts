import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from 'node:crypto';

/**
 * The codes that an authenticator app shows (RFC 6238), and how their secret
 * is kept. Only what every such app can do: SHA-1, 6 digits, 30 seconds.
 */

const STEP_SECONDS = 30;
const DIGITS = 6;
/** The size RFC 4226 recommends. */
const SECRET_BYTES = 20;
/** A phone's clock can be a little off: the code before and the one after count too. */
const DRIFT_STEPS = 1;

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function newCodeSecret(): string {
  return toBase32(randomBytes(SECRET_BYTES));
}

/** The half minute a moment is in, counted from 1970. */
export function stepAt(now: Date): number {
  return Math.floor(now.getTime() / 1000 / STEP_SECONDS);
}

export function codeAt(secret: string, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac('sha1', fromBase32(secret)).update(counter).digest();
  // Which four bytes to read is in the last one (RFC 4226, section 5.3).
  const at = mac.readUInt8(mac.length - 1) % 16;
  const number = mac.readUInt32BE(at) % 2 ** 31;
  return String(number % 10 ** DIGITS).padStart(DIGITS, '0');
}

/** The half minute this code belongs to, if it is a right one that is newer than the last one used. */
export function stepOfCode(
  secret: string,
  code: string,
  now: Date,
  lastStep: number,
): number | undefined {
  const current = stepAt(now);
  for (let step = current - DRIFT_STEPS; step <= current + DRIFT_STEPS; step += 1) {
    if (step > lastStep && codeAt(secret, step) === code) {
      return step;
    }
  }
  return undefined;
}

/** What the QR code holds. The app shows `issuer` and `email` beside the code. */
export function setupLink(secret: string, issuer: string, email: string): string {
  // SHA-1, 6 digits and 30 seconds are what an app takes when the link does not
  // say. Leaving them out keeps the QR code coarse, which is easier to scan.
  const query = new URLSearchParams({ secret, issuer });
  return `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(email)}?${query.toString()}`;
}

/** 32 characters without the look-alikes 0, O, 1 and I, so five random bits pick one. */
const BACKUP_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const BACKUP_LENGTH = 8;

export function newBackupCode(): string {
  return Array.from(randomBytes(BACKUP_LENGTH), (byte) => BACKUP_ALPHABET.charAt(byte % 32)).join(
    '',
  );
}

const IV_BYTES = 12;
const TAG_BYTES = 16;

/**
 * Keeps the secrets, with keys that are not in the database, so a copy of the
 * database gives nobody a code. Another `AUTH_SECRET` makes every sign-in code
 * stop working.
 */
export class CodeVault {
  private readonly encryptionKey: Buffer;
  private readonly hashKey: Buffer;

  constructor(authSecret: string) {
    const key = (purpose: string) => Buffer.from(hkdfSync('sha256', authSecret, '', purpose, 32));
    this.encryptionKey = key('hoa-hub sign-in code secrets');
    this.hashKey = key('hoa-hub backup codes');
  }

  /** The account is part of the seal, so a secret copied to another row does not open. */
  seal(secret: string, accountId: number): string {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv('aes-256-gcm', this.encryptionKey, iv, {
      authTagLength: TAG_BYTES,
    }).setAAD(Buffer.from(String(accountId)));
    const sealed = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), sealed]).toString('base64url');
  }

  open(sealed: string, accountId: number): string {
    const bytes = Buffer.from(sealed, 'base64url');
    const decipher = createDecipheriv(
      'aes-256-gcm',
      this.encryptionKey,
      bytes.subarray(0, IV_BYTES),
      { authTagLength: TAG_BYTES },
    )
      .setAAD(Buffer.from(String(accountId)))
      .setAuthTag(bytes.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
    return Buffer.concat([
      decipher.update(bytes.subarray(IV_BYTES + TAG_BYTES)),
      decipher.final(),
    ]).toString('utf8');
  }

  /** With a key: a backup code is short enough to find from a plain hash by trying them all. */
  hashBackupCode(code: string, accountId: number): string {
    return createHmac('sha256', this.hashKey)
      .update(`${String(accountId)}:${code}`)
      .digest('hex');
  }
}

function toBase32(bytes: Buffer): string {
  const bits = Array.from(bytes, (byte) => byte.toString(2).padStart(8, '0')).join('');
  return (bits.match(/.{5}/g) ?? [])
    .map((five) => BASE32.charAt(Number.parseInt(five, 2)))
    .join('');
}

function fromBase32(text: string): Buffer {
  const bits = Array.from(text, (letter) =>
    BASE32.indexOf(letter).toString(2).padStart(5, '0'),
  ).join('');
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => Number.parseInt(byte, 2)));
}
