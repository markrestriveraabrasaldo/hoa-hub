import { hash, verify } from '@node-rs/argon2';

/** `Algorithm.Argon2id` in the library. Its enum cannot be imported under our compiler settings. */
const ARGON2ID = 2;

/**
 * Argon2id with the OWASP minimum from SEC-4: 19 MiB of memory, 2 passes,
 * 1 thread. Raise these when hosting is chosen and its capacity is known. A
 * stored hash carries its own settings, so older hashes keep working.
 */
const ARGON2ID_SETTINGS = {
  algorithm: ARGON2ID,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

/** Turns a password into a salted one-way hash. The password cannot be read back from it. */
export async function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2ID_SETTINGS);
}

/** Checks a password against a stored hash. A hash that cannot be read counts as no match. */
export async function verifyPassword(storedHash: string, password: string): Promise<boolean> {
  try {
    return await verify(storedHash, password);
  } catch {
    return false;
  }
}
