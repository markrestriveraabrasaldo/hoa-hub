/** One email to one person. Plain text only: no proposal asks for more. */
export interface EmailMessage {
  readonly to: string;
  readonly subject: string;
  readonly text: string;
  /** Extra headers, such as the ones that let an email program stop a kind of email. */
  readonly headers?: Readonly<Record<string, string>>;
}

/** Thrown when an email could not be handed to the email service. */
export class EmailNotSentError extends Error {
  constructor(options?: ErrorOptions) {
    super('The email could not be sent.', options);
    this.name = 'EmailNotSentError';
  }
}

/**
 * Sends email. Features depend on this class, never on a provider, so the
 * provider can be swapped and tests can use a fake (add-auth Decision 8).
 */
export abstract class EmailSender {
  /**
   * Sends one email, or throws `EmailNotSentError`. A caller must not treat
   * its step as done when this throws.
   */
  abstract send(message: EmailMessage): Promise<void>;
}
