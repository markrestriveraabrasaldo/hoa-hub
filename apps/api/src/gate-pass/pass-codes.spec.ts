import { describe, expect, it } from 'vitest';
import { AppConfig, loadAppConfig } from '../config/app-config.js';
import { PassCodes } from './pass-codes.js';

const config = loadAppConfig();
const codes = new PassCodes(config);
const elsewhere = new PassCodes(
  Object.assign(Object.create(AppConfig.prototype), config, {
    authSecret: 'another-secret-'.repeat(4),
  }),
);

describe('the codes of a pass', () => {
  it('are the same every time for one pass, and different for each pass', () => {
    const seeds = Array.from({ length: 200 }, () => codes.newSeed());
    const pairs = seeds.map((seed) => codes.codesFor(seed));

    expect(codes.codesFor(seeds[0] ?? '')).toEqual(pairs[0]);
    expect(new Set(pairs.map(({ linkToken }) => linkToken)).size).toBe(200);
    expect(new Set(pairs.map(({ backupCode }) => backupCode)).size).toBe(200);
  });

  it('are a token of 128 bits, and 8 characters that nobody can mix up', () => {
    for (let index = 0; index < 200; index += 1) {
      const { linkToken, backupCode } = codes.codesFor(codes.newSeed());
      expect(Buffer.from(linkToken, 'base64url')).toHaveLength(16);
      expect(backupCode).toMatch(/^[2-9A-HJ-NP-Z]{8}$/);
    }
  });

  it('cannot be worked out, or found by their hash, without the secret of the server', () => {
    const seed = codes.newSeed();
    const { linkToken, backupCode } = codes.codesFor(seed);

    expect(elsewhere.codesFor(seed)).not.toEqual({ linkToken, backupCode });
    expect(elsewhere.hash(backupCode)).not.toBe(codes.hash(backupCode));
    // A hash from the database is no code itself.
    expect(codes.hash(codes.hash(backupCode))).not.toBe(codes.hash(backupCode));
  });
});
