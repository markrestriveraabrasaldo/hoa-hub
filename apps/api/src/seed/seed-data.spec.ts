import { describe, expect, it } from 'vitest';
import {
  SEED_EMAIL_DOMAIN,
  SEED_ESTATES,
  SEED_HOAS,
  SEED_PRODUCT_OWNERS,
  type SeedPerson,
} from './seed-data.js';

function everyone(): SeedPerson[] {
  return [
    ...SEED_PRODUCT_OWNERS,
    ...SEED_ESTATES.flatMap((estate) => [...estate.admins, ...estate.security]),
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

  it('has two HOAs and a large one, each with lots, an admin, a guard and members on its own lots', () => {
    const main = SEED_HOAS.slice(0, 3);
    expect(main).toHaveLength(3);
    for (const hoa of main) {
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

  it('puts the maps in a national park with no homes, and only on lots the HOA has', () => {
    for (const { lots, map } of SEED_HOAS) {
      const [longitude, latitude] = map.middle;
      expect(longitude).toBeGreaterThan(120.72);
      expect(longitude).toBeLessThan(120.76);
      expect(latitude).toBeGreaterThan(15.17);
      expect(latitude).toBeLessThan(15.22);
      const known = new Set(lots);
      expect(map.lots.filter(({ lot }) => !known.has(lot))).toEqual([]);
    }
  });

  it('has an HOA with 2,000 lots, all on its map', () => {
    const large = SEED_HOAS.find((hoa) => hoa.lots.length === 2000);

    expect(large?.map.lots).toHaveLength(2000);
  });
});
