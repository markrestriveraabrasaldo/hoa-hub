import { describe, expect, it } from 'vitest';
import { SEED_EMAIL_DOMAIN, SEED_HOAS, SEED_PRODUCT_OWNERS, type SeedPerson } from './seed-data.js';

function everyone(): SeedPerson[] {
  return [
    ...SEED_PRODUCT_OWNERS,
    ...SEED_HOAS.flatMap((hoa) => [...hoa.admins, ...hoa.security, ...hoa.members]),
  ];
}

describe('seed data', () => {
  it('uses only email addresses on the reserved test domain, which cannot receive mail', () => {
    expect(SEED_EMAIL_DOMAIN).toMatch(/\.test$/);
    for (const who of everyone()) {
      expect(who.email).toMatch(/^[a-z]+\.[a-z]+@hoa-hub\.test$/);
    }
  });

  it('holds no phone number or other run of digits that could be a real contact detail', () => {
    for (const who of everyone()) {
      expect(Object.keys(who)).not.toContain('phone');
      expect(JSON.stringify(who)).not.toMatch(/\d{5,}/);
    }
  });

  it('gives every person a different email address', () => {
    const emails = everyone().map((who) => who.email);

    expect(new Set(emails).size).toBe(emails.length);
  });

  it('has two HOAs, each with lots, an admin, a guard and members on its own lots', () => {
    expect(SEED_HOAS).toHaveLength(2);
    for (const hoa of SEED_HOAS) {
      expect(hoa.lots.length).toBeGreaterThanOrEqual(3);
      expect(hoa.admins.length).toBeGreaterThanOrEqual(1);
      expect(hoa.security.length).toBeGreaterThanOrEqual(1);
      expect(hoa.members.length).toBeGreaterThanOrEqual(2);
      for (const member of hoa.members) {
        expect(hoa.lots).toContain(member.lot);
      }
    }
    expect(SEED_PRODUCT_OWNERS.length).toBeGreaterThanOrEqual(1);
  });
});
