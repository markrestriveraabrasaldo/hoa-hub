import type { Residency } from '../auth/auth.schema.js';

/**
 * Made-up data for local development and tests. Nothing here describes a real
 * HOA or a real person. Keep it that way: never paste in a real name, address,
 * email or phone number.
 *
 * - Every email is on `hoa-hub.test`. The `.test` ending is reserved for
 *   testing and can never receive mail.
 * - Nobody has a phone number. There is no range of phone numbers set aside
 *   for examples, so any number we made up could belong to someone.
 */
export const SEED_EMAIL_DOMAIN = 'hoa-hub.test';

/**
 * Every seeded account signs in with this password. It is public, which is
 * why the seed only runs against a database on this computer.
 */
export const SEED_PASSWORD = 'hoa-hub-local-only';

export interface SeedPerson {
  readonly name: string;
  readonly email: string;
}

export interface SeedMember extends SeedPerson {
  /** The name of one of this HOA's lots. */
  readonly lot: string;
  readonly residency: Residency;
  /** `pending` is someone who signed up and is waiting for an HOA Admin. */
  readonly status: 'active' | 'pending';
}

export interface SeedHoa {
  readonly name: string;
  readonly lots: readonly string[];
  readonly admins: readonly SeedPerson[];
  readonly security: readonly SeedPerson[];
  readonly members: readonly SeedMember[];
}

function person(name: string): SeedPerson {
  const email = `${name.toLowerCase().replaceAll(' ', '.')}@${SEED_EMAIL_DOMAIN}`;
  return { name, email };
}

/** Product Owners run the product and belong to no HOA. */
export const SEED_PRODUCT_OWNERS: readonly SeedPerson[] = [person('Sam Navarro')];

/** Two HOAs, so that every check that one HOA cannot see another has data to use. */
export const SEED_HOAS: readonly SeedHoa[] = [
  {
    name: 'Greenfield Village',
    lots: ['Phase 1, Lot 4', 'Phase 2, Lot 14', 'Phase 3, Lot 22', 'Phase 3, Lot 31'],
    admins: [person('Maria Lim')],
    security: [person('Rico Santos')],
    members: [
      { ...person('Juan Cruz'), lot: 'Phase 2, Lot 14', residency: 'owner', status: 'active' },
      { ...person('Ana Reyes'), lot: 'Phase 3, Lot 22', residency: 'tenant', status: 'active' },
      { ...person('Ben Santos'), lot: 'Phase 3, Lot 31', residency: 'owner', status: 'pending' },
    ],
  },
  {
    name: 'WC Village 3',
    lots: ['Lot 2', 'Lot 9', 'Lot 12'],
    admins: [person('Liza Tan')],
    security: [person('Ben Aquino')],
    members: [
      { ...person('Maria Lopez'), lot: 'Lot 9', residency: 'owner', status: 'active' },
      { ...person('Ana Cruz'), lot: 'Lot 2', residency: 'tenant', status: 'active' },
      { ...person('Tess Garcia'), lot: 'Lot 2', residency: 'tenant', status: 'pending' },
    ],
  },
];
