import { describe, expect, it } from 'vitest';
import { hashPassword } from '../auth/password-hashing.js';
import { maskForLog } from './mask.js';

const EMAIL = 'ana.reyes@hoa-hub.test';
const PASSWORD = 'made-up-test-password';
const SESSION_TOKEN = 'k44iRX87BDw5btJBLelEZq0CxPPoVl7O';
const LINK_TOKEN = '9f8a7b6c5d4e3f2a1b0c9d8e7f6a5b4c3d2e1f0a';

describe('maskForLog', () => {
  it('hides the value of any field with a secret-sounding name', () => {
    const masked = maskForLog({
      password: PASSWORD,
      newPassword: PASSWORD,
      sessionToken: SESSION_TOKEN,
      'set-cookie': `session=${SESSION_TOKEN}`,
      Authorization: `Bearer ${SESSION_TOKEN}`,
      nested: { resetToken: LINK_TOKEN },
    });

    expect(masked).toEqual({
      password: '[hidden]',
      newPassword: '[hidden]',
      sessionToken: '[hidden]',
      'set-cookie': '[hidden]',
      Authorization: '[hidden]',
      nested: { resetToken: '[hidden]' },
    });
  });

  it('shows the id of a gate pass, but nothing else that is named like a password', () => {
    expect(maskForLog({ passId: 7, passIdentity: 'a', userPass: 'b' })).toEqual({
      passId: 7,
      passIdentity: '[hidden]',
      userPass: '[hidden]',
    });
  });

  it('hides email addresses wherever they appear', () => {
    const masked = maskForLog({
      email: EMAIL,
      message: `Could not send to ${EMAIL}, try again`,
      recipients: [EMAIL, 'Ben Cruz <ben.cruz@hoa-hub.test>'],
    });

    expect(masked).toEqual({
      email: '[email]',
      message: 'Could not send to [email], try again',
      recipients: ['[email]', 'Ben Cruz <[email]>'],
    });
  });

  it('hides tokens inside longer text, such as a link', () => {
    const masked = maskForLog({
      url: `https://hoa-hub.test/reset?code=${LINK_TOKEN}`,
      note: `session ${SESSION_TOKEN} ended`,
    });

    expect(masked).toEqual({
      url: 'https://hoa-hub.test/reset?code=[token]',
      note: 'session [token] ended',
    });
  });

  it('hides a password hash even under an ordinary field name', async () => {
    const stored = await hashPassword(PASSWORD);

    expect(maskForLog({ value: stored })).toEqual({ value: '[hash]' });
  });

  it('keeps ids, HOA ids, event names, numbers, dates and ordinary words', () => {
    const fields = {
      accountId: 12,
      hoaId: 3,
      action: 'membership_approved',
      status: 'pending',
      count: 5n,
      at: new Date('2026-12-28T06:00:00.000Z'),
      note: 'internationalization-and-localization',
    };

    expect(maskForLog(fields)).toEqual({
      ...fields,
      count: '5',
      at: '2026-12-28T06:00:00.000Z',
    });
  });

  it('masks the message of an error and drops its stack', () => {
    const error = new Error(`duplicate key for ${EMAIL}`);

    expect(maskForLog({ error })).toEqual({
      error: { name: 'Error', message: 'duplicate key for [email]' },
    });
  });
});
