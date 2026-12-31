import { describe, expect, it } from 'vitest';
import {
  codeAt,
  CodeVault,
  newBackupCode,
  newCodeSecret,
  setupLink,
  stepAt,
  stepOfCode,
} from './one-time-codes.js';

/** `12345678901234567890`, the key of the examples in RFC 6238, in base 32. */
const RFC_KEY = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

describe('the codes of an authenticator app', () => {
  it.each([
    [59, '287082'],
    [1_111_111_109, '081804'],
    [1_111_111_111, '050471'],
    [1_234_567_890, '005924'],
    [2_000_000_000, '279037'],
    [20_000_000_000, '353130'],
  ])('at %i seconds is the one of RFC 6238', (seconds, code) => {
    expect(codeAt(RFC_KEY, stepAt(new Date(seconds * 1000)))).toBe(code);
  });

  it('is right for half a minute more on either side, and never once it was used', () => {
    const now = new Date('2026-12-31T04:00:10Z');
    const step = stepAt(now);
    for (const near of [step - 1, step, step + 1]) {
      expect(stepOfCode(RFC_KEY, codeAt(RFC_KEY, near), now, 0)).toBe(near);
      expect(stepOfCode(RFC_KEY, codeAt(RFC_KEY, near), now, near)).toBeUndefined();
    }
    expect(stepOfCode(RFC_KEY, codeAt(RFC_KEY, step - 2), now, 0)).toBeUndefined();
    expect(stepOfCode(RFC_KEY, codeAt(RFC_KEY, step + 2), now, 0)).toBeUndefined();
  });

  it('gives the QR code what every app reads', () => {
    const link = new URL(setupLink(RFC_KEY, 'app.example.com', 'maria@example.com'));
    expect(link.href).toContain('otpauth://totp/app.example.com:maria%40example.com?');
    expect(Object.fromEntries(link.searchParams)).toEqual({
      secret: RFC_KEY,
      issuer: 'app.example.com',
    });
  });

  it('makes a new key and new backup codes each time', () => {
    expect(newCodeSecret()).toMatch(/^[A-Z2-7]{32}$/);
    expect(newCodeSecret()).not.toBe(newCodeSecret());
    expect(newBackupCode()).toMatch(/^[2-9A-HJ-NP-Z]{8}$/);
    expect(newBackupCode()).not.toBe(newBackupCode());
  });
});

describe('how the secrets are kept', () => {
  const vault = new CodeVault('made-up-secret-of-one-server-000000');

  it('opens only for the same account and the same server', () => {
    const sealed = vault.seal(RFC_KEY, 7);
    expect(sealed).not.toContain(RFC_KEY);
    expect(vault.open(sealed, 7)).toBe(RFC_KEY);
    expect(() => vault.open(sealed, 8)).toThrow('unable to authenticate');
    expect(() => new CodeVault('made-up-secret-of-another-one-00000').open(sealed, 7)).toThrow(
      'unable to authenticate',
    );
  });

  it('hashes the same backup code differently for each account', () => {
    expect(vault.hashBackupCode('7KQ2M9XT', 7)).not.toBe(vault.hashBackupCode('7KQ2M9XT', 8));
  });
});
