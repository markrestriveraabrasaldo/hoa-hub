import { describe, expect, it } from 'vitest';
import {
  MAX_PASSWORD_LENGTH,
  PASSWORD_PROBLEM_MESSAGES,
  passwordProblem,
} from './password-rules.js';

describe('passwordProblem', () => {
  it('accepts a 12-character password that is not on the common list', () => {
    expect(passwordProblem('tuba-lake-47')).toBeUndefined();
  });

  it('accepts exactly 10 characters', () => {
    expect(passwordProblem('tuba-lak47')).toBeUndefined();
  });

  it('rejects 9 characters, and the message says the minimum is 10', () => {
    expect(passwordProblem('tuba-la47')).toBe('too_short');
    expect(PASSWORD_PROBLEM_MESSAGES.too_short).toBe('Use at least 10 characters.');
  });

  it('rejects "password123456" as too common', () => {
    expect(passwordProblem('password123456')).toBe('too_common');
    expect(PASSWORD_PROBLEM_MESSAGES.too_common).toContain('too common');
  });

  it.each(['qwertyuiop', '1234567890', 'passwordpassword', 'administrator'])(
    'rejects "%s", which is on the list as it stands',
    (password) => {
      expect(passwordProblem(password)).toBe('too_common');
    },
  );

  it('rejects a listed password whatever its capitals, and with digits added to the end', () => {
    expect(passwordProblem('PassWord123456')).toBe('too_common');
    expect(passwordProblem('QWERTYUIOP')).toBe('too_common');
    expect(passwordProblem('sunshine2026')).toBe('too_common');
  });

  it('rejects a password longer than the limit', () => {
    expect(passwordProblem('k'.repeat(MAX_PASSWORD_LENGTH))).toBeUndefined();
    expect(passwordProblem('k'.repeat(MAX_PASSWORD_LENGTH + 1))).toBe('too_long');
  });
});
