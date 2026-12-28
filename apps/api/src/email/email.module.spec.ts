import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import { FakeEmailSender } from '../../test/fake-email-sender.js';
import { ConfigModule } from '../config/config.module.js';
import { EmailNotSentError, EmailSender } from './email-sender.js';
import { EmailModule } from './email.module.js';

const MESSAGE = { to: 'ana.reyes@hoa-hub.test', subject: 'Verify your email', text: 'Hello.' };

async function moduleWithFake(fake: FakeEmailSender): Promise<EmailSender> {
  const moduleRef = await Test.createTestingModule({ imports: [ConfigModule, EmailModule] })
    .overrideProvider(EmailSender)
    .useValue(fake)
    .compile();
  return moduleRef.get(EmailSender);
}

describe('EmailSender in tests', () => {
  it('is replaced by the fake, which keeps what was sent and sends nothing', async () => {
    const fake = new FakeEmailSender();
    const sender = await moduleWithFake(fake);

    await sender.send(MESSAGE);

    expect(fake.sent).toEqual([MESSAGE]);
    expect(fake.sentTo('ana.reyes@hoa-hub.test')).toHaveLength(1);
    expect(fake.sentTo('ben.cruz@hoa-hub.test')).toHaveLength(0);
  });

  it('fails like the real one when the email service is down, then recovers', async () => {
    const fake = new FakeEmailSender();
    const sender = await moduleWithFake(fake);
    fake.goDown();

    await expect(sender.send(MESSAGE)).rejects.toBeInstanceOf(EmailNotSentError);
    expect(fake.sent).toHaveLength(0);

    fake.comeBack();
    await sender.send(MESSAGE);
    expect(fake.sent).toHaveLength(1);
  });
});
