import { Injectable } from '@nestjs/common';
import webPush from 'web-push';
import { carrierAddress } from './push-address.js';
import { PushKeys } from './push-keys.js';
import {
  answerFor,
  type PushAnswer,
  type PushMessage,
  PushSender,
  type PushTarget,
} from './push-sender.js';

/** A carrying service that takes longer than this is tried again later. */
const TIMEOUT_MS = 10_000;

/**
 * Web Push through the `web-push` library, which encrypts the message for the
 * device (RFC 8291) and signs our request (RFC 8292). The request itself is
 * made here, so that it goes to the parsed address of a known carrying service
 * only, and never follows a redirect (Decision 8).
 */
@Injectable()
export class WebPushSender extends PushSender {
  constructor(private readonly keys: PushKeys) {
    super();
  }

  async send(target: PushTarget, message: PushMessage): Promise<PushAnswer> {
    const address = carrierAddress(target.address);
    if (address === undefined) {
      // Saved before the list of carrying services changed. Nothing is called.
      return { outcome: 'refused', status: 0 };
    }
    const request = this.requestFor(address, target, message);
    if (request === undefined) {
      // Keys that no message can be encrypted with. Trying again would change nothing.
      return { outcome: 'refused', status: 0 };
    }
    try {
      const answer = await fetch(address, {
        method: 'POST',
        headers: request.headers,
        body: new Uint8Array(request.body),
        redirect: 'manual',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      // Only the code is read. Nothing of the answer is kept or passed on.
      await answer.body?.cancel();
      return answerFor(answer.status);
    } catch {
      // Not reached, or too slow.
      return { outcome: 'later', status: null };
    }
  }

  /** The encrypted message and the headers that sign it, or nothing when the keys of the device are no keys. */
  private requestFor(
    address: URL,
    target: PushTarget,
    { title, body, path, tag, keepSeconds, isUrgent }: PushMessage,
  ): { readonly headers: Record<string, string>; readonly body: Buffer } | undefined {
    try {
      const request = webPush.generateRequestDetails(
        { endpoint: address.href, keys: { p256dh: target.p256dh, auth: target.auth } },
        JSON.stringify({ title, body, path, tag }),
        {
          TTL: keepSeconds,
          urgency: isUrgent ? 'high' : 'normal',
          vapidDetails: {
            subject: this.keys.subject,
            publicKey: this.keys.publicKey,
            privateKey: this.keys.privateKey,
          },
        },
      );
      if (!Buffer.isBuffer(request.body)) {
        return undefined;
      }
      return { headers: request.headers, body: request.body };
    } catch {
      return undefined;
    }
  }
}
