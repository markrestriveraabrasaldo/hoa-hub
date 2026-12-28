import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from './password-hashing.js';

const PASSWORD = 'made-up-test-password';

describe('password hashing', () => {
  it('stores no readable form of the password', async () => {
    const stored = await hashPassword(PASSWORD);

    expect(stored).not.toContain(PASSWORD);
    expect(stored).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
  });

  it('gives a different hash each time, because each one has its own salt', async () => {
    expect(await hashPassword(PASSWORD)).not.toBe(await hashPassword(PASSWORD));
  });

  it('accepts the right password and refuses a wrong one', async () => {
    const stored = await hashPassword(PASSWORD);

    await expect(verifyPassword(stored, PASSWORD)).resolves.toBe(true);
    await expect(verifyPassword(stored, `${PASSWORD}x`)).resolves.toBe(false);
  });

  it('refuses when the stored value is not a hash', async () => {
    await expect(verifyPassword('not-a-hash', PASSWORD)).resolves.toBe(false);
  });
});
