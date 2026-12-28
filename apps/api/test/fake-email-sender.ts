import { type EmailMessage, EmailNotSentError, EmailSender } from '../src/email/email-sender.js';

/**
 * Stands in for the email service in tests. It sends nothing, keeps what it
 * was asked to send, and can pretend the email service is down.
 *
 * Put it in a test module with
 * `.overrideProvider(EmailSender).useValue(fakeEmailSender)`.
 */
export class FakeEmailSender extends EmailSender {
  /** Every email sent so far, oldest first. */
  readonly sent: EmailMessage[] = [];
  private down = false;

  override send(message: EmailMessage): Promise<void> {
    if (this.down) {
      return Promise.reject(new EmailNotSentError());
    }
    this.sent.push(message);
    return Promise.resolve();
  }

  /** From now on, every send fails, as when the email service is down. */
  goDown(): void {
    this.down = true;
  }

  /** The email service works again. */
  comeBack(): void {
    this.down = false;
  }

  /** The emails sent to one address, oldest first. */
  sentTo(address: string): EmailMessage[] {
    return this.sent.filter((message) => message.to === address);
  }
}
