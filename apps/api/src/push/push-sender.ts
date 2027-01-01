/** A device as a carrying service needs it. Never log any of it. */
export interface PushTarget {
  readonly address: string;
  readonly p256dh: string;
  readonly auth: string;
}

/** What the device shows. It is encrypted for the device, so the carrying service cannot read it. */
export interface PushMessage {
  /** The name of the HOA. */
  readonly title: string;
  /** One sentence, without a name, a plate, a reason or an amount (Decision 4). */
  readonly body: string;
  /** A path of the app that a tap opens. */
  readonly path: string;
  /** A newer notification with the same tag takes the place of the older one. */
  readonly tag: string;
  /** How long the carrying service keeps it for a phone that is off. */
  readonly keepSeconds: number;
  /** News of a gate is only useful now. */
  readonly isUrgent: boolean;
}

/**
 * What the carrying service did with a message (Decision 2):
 * `taken` it has it; `later` it could not be reached, was too slow, or said to
 * wait; `gone` the device no longer exists; `refused` any other answer, which
 * the same request would get again.
 */
export type PushAnswer =
  | { readonly outcome: 'taken' | 'later' | 'gone'; readonly status: number | null }
  | { readonly outcome: 'refused'; readonly status: number };

/**
 * Hands a notification to the carrying service of a device. Features depend on
 * this class, never on a library, so the library can be swapped and tests use
 * a stand-in (Decision 6). It never throws: what went wrong is the answer.
 */
export abstract class PushSender {
  abstract send(target: PushTarget, message: PushMessage): Promise<PushAnswer>;
}

/** What a carrying service's answer code means. A redirect is `refused`: it is never followed. */
export function answerFor(status: number): PushAnswer {
  if (status >= 200 && status < 300) {
    return { outcome: 'taken', status };
  }
  if (status === 404 || status === 410) {
    return { outcome: 'gone', status };
  }
  if (status === 429 || status >= 500) {
    return { outcome: 'later', status };
  }
  return { outcome: 'refused', status };
}
