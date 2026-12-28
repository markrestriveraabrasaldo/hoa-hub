import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { AppConfig, loadAppConfig } from '../config/app-config.js';
import { EmailNotSentError } from './email-sender.js';
import { SmtpEmailSender } from './smtp-email-sender.js';

/** The test inbox from compose.yaml, which shows what it received on port 8025. */
const INBOX_API = 'http://localhost:8025/api/v1';

/** Asks the test inbox for the emails with this subject, as the inbox describes them. */
async function findInInbox(subject: string): Promise<unknown> {
  const query = encodeURIComponent(`subject:"${subject}"`);
  const response = await fetch(`${INBOX_API}/search?query=${query}`);
  return response.json();
}

describe('SmtpEmailSender', () => {
  it('delivers an email to the email server', async () => {
    const sender = new SmtpEmailSender(loadAppConfig());
    const subject = `Test email ${randomUUID()}`;

    await sender.send({
      to: 'ana.reyes@hoa-hub.test',
      subject,
      text: 'Hello from the test suite.',
    });
    sender.onApplicationShutdown();

    expect(await findInInbox(subject)).toMatchObject({
      messages_count: 1,
      messages: [
        {
          Subject: subject,
          From: { Address: 'no-reply@hoa-hub.test' },
          To: [{ Address: 'ana.reyes@hoa-hub.test' }],
          Snippet: 'Hello from the test suite.',
        },
      ],
    });
  });

  it('reports a failure when the email server cannot be reached', async () => {
    const working = loadAppConfig();
    const sender = new SmtpEmailSender(
      new AppConfig({
        port: working.port,
        databaseUrl: working.databaseUrl,
        smtpUrl: 'smtp://localhost:1',
        mailFrom: working.mailFrom,
        appUrl: working.appUrl,
        authSecret: working.authSecret,
        storage: working.storage,
      }),
    );

    await expect(
      sender.send({ to: 'ana.reyes@hoa-hub.test', subject: 'Never sent', text: 'Never sent.' }),
    ).rejects.toBeInstanceOf(EmailNotSentError);
    sender.onApplicationShutdown();
  });
});
