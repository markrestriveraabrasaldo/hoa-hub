import { Logger, type LoggerService } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AppLogger } from './app-logger.js';

const EMAIL = 'ana.reyes@hoa-hub.test';
const PASSWORD = 'made-up-test-password';
const SESSION_TOKEN = 'k44iRX87BDw5btJBLelEZq0CxPPoVl7O';

/** Collects what would have been written to the log. */
class RecordingLogger implements LoggerService {
  readonly lines: string[] = [];

  log(message: unknown): void {
    this.lines.push(`log ${String(message)}`);
  }

  warn(message: unknown): void {
    this.lines.push(`warn ${String(message)}`);
  }

  error(message: unknown): void {
    this.lines.push(`error ${String(message)}`);
  }
}

describe('AppLogger', () => {
  let written: RecordingLogger;

  beforeEach(() => {
    written = new RecordingLogger();
    Logger.overrideLogger(written);
  });

  afterEach(() => {
    Logger.overrideLogger(false);
  });

  it('writes a failed sign-in with no email address, password or token in the line', () => {
    new AppLogger().warn('sign_in_failed', {
      accountId: 12,
      hoaId: 3,
      email: EMAIL,
      password: PASSWORD,
      sessionToken: SESSION_TOKEN,
      detail: `wrong password for ${EMAIL} on session ${SESSION_TOKEN}`,
    });

    expect(written.lines).toHaveLength(1);
    const [line] = written.lines;
    expect(line).not.toContain(EMAIL);
    expect(line).not.toContain('@');
    expect(line).not.toContain(PASSWORD);
    expect(line).not.toContain(SESSION_TOKEN);
    expect(line).toBe(
      'warn {"event":"sign_in_failed","accountId":12,"hoaId":3,"email":"[email]",' +
        '"password":"[hidden]","sessionToken":"[hidden]",' +
        '"detail":"wrong password for [email] on session [token]"}',
    );
  });

  it('writes an event as one line of JSON with its name first', () => {
    new AppLogger().event('membership_approved', { accountId: 12, hoaId: 3 });

    expect(written.lines).toEqual(['log {"event":"membership_approved","accountId":12,"hoaId":3}']);
  });

  it('masks the error it is given', () => {
    new AppLogger().error('email_not_sent', new Error(`rejected ${EMAIL}`), { accountId: 12 });

    expect(written.lines).toEqual([
      'error {"event":"email_not_sent","accountId":12,"error":{"name":"Error","message":"rejected [email]"}}',
    ]);
  });
});
