import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { AppConfig } from '../config/app-config.js';
import { type EmailMessage, EmailNotSentError, EmailSender } from './email-sender.js';

/** Sends email over SMTP, which every email provider supports. */
@Injectable()
export class SmtpEmailSender extends EmailSender implements OnApplicationShutdown {
  private readonly transporter: Transporter;
  private readonly from: string;

  constructor(config: AppConfig) {
    super();
    this.transporter = createTransport(config.smtpUrl);
    this.from = config.mailFrom;
  }

  override async send(message: EmailMessage): Promise<void> {
    try {
      await this.transporter.sendMail({
        from: this.from,
        to: message.to,
        subject: message.subject,
        text: message.text,
        ...(message.headers === undefined ? {} : { headers: { ...message.headers } }),
      });
    } catch (error) {
      throw new EmailNotSentError({ cause: error });
    }
  }

  onApplicationShutdown(): void {
    this.transporter.close();
  }
}
