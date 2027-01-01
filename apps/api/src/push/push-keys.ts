import { createECDH, hkdfSync } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { AppConfig } from '../config/app-config.js';

/**
 * The key that carrying services know this server by (VAPID, RFC 8292). It is
 * not a setting: it is worked out from the server secret for this one purpose
 * (Decision 7), so there is nothing new to fill in or to keep. A new server
 * secret gives a new key, and every device then turns itself on again.
 */
@Injectable()
export class PushKeys {
  /** Given to a signed-in person's browser when it turns a device on. Not a secret. */
  readonly publicKey: string;
  /** Never log this. */
  readonly privateKey: string;
  /** Who a carrying service may write to about our messages. */
  readonly subject: string;

  constructor(config: AppConfig) {
    const curve = createECDH('prime256v1');
    curve.setPrivateKey(privateNumber(config.authSecret));
    this.publicKey = curve.getPublicKey().toString('base64url');
    this.privateKey = curve.getPrivateKey().toString('base64url');
    this.subject = `mailto:${addressIn(config.mailFrom)}`;
  }
}

/** 32 bytes that are a private key on the curve. Nearly all are, and the count is for the rest. */
function privateNumber(secret: string): Buffer {
  for (let tries = 0; ; tries += 1) {
    const candidate = Buffer.from(
      hkdfSync('sha256', secret, '', `hoa-hub phone notifications ${String(tries)}`, 32),
    );
    try {
      createECDH('prime256v1').setPrivateKey(candidate);
      return candidate;
    } catch {
      // Zero, or not below the order of the curve: one in 2^32. Try the next.
    }
  }
}

/** The bare address of a sender such as `HOA Hub <no-reply@example.com>`. */
function addressIn(mailFrom: string): string {
  return /<([^>]+)>/.exec(mailFrom)?.[1] ?? mailFrom.trim();
}
