import type { Residency } from '../auth/auth.schema.js';
import type { Centavos } from '../payments/money.js';
import type { PaymentMethod } from '../payments/payments.schema.js';

/**
 * Made-up data for local development and tests. Nothing here describes a real
 * HOA or a real person. Keep it that way: never paste in a real name, address,
 * email or phone number.
 *
 * - Every email is on `hoa-hub.test`. The `.test` ending is reserved for
 *   testing and can never receive mail.
 * - Payment details, reference numbers and amounts are made up too. There are
 *   no receipts, and no account number that could belong to someone.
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

/** A payment towards the dues of one month. */
export interface SeedPayment {
  /** The name of a member. The payment is for their lot. */
  readonly by: string;
  /** Which month's bill: 0 is this month, 1 is last month. */
  readonly monthsAgo: number;
  readonly amount: Centavos;
  readonly method: PaymentMethod;
  readonly reference: string;
  /** A `pending` payment waits for an HOA Admin to review it. */
  readonly status: 'approved' | 'pending';
}

export interface SeedBilling {
  readonly monthlyAmount: Centavos;
  readonly partialPaymentsAllowed: boolean;
  readonly paymentDetails: string;
  /** Lots that pay another monthly amount. */
  readonly customAmounts: readonly { readonly lot: string; readonly monthlyAmount: Centavos }[];
  /** How many months have bills, up to and including this month. */
  readonly billedMonths: number;
  readonly payments: readonly SeedPayment[];
}

export interface SeedHoa {
  readonly name: string;
  readonly lots: readonly string[];
  readonly admins: readonly SeedPerson[];
  readonly security: readonly SeedPerson[];
  readonly members: readonly SeedMember[];
  readonly billing: SeedBilling;
}

function person(name: string): SeedPerson {
  const email = `${name.toLowerCase().replaceAll(' ', '.')}@${SEED_EMAIL_DOMAIN}`;
  return { name, email };
}

function payment(
  by: string,
  monthsAgo: number,
  amount: Centavos,
  method: PaymentMethod,
  reference: string,
  status: SeedPayment['status'],
): SeedPayment {
  return { by, monthsAgo, amount, method, reference, status };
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
    billing: {
      monthlyAmount: 150_000,
      partialPaymentsAllowed: true,
      paymentDetails:
        'Made-up details for testing.\nCash: at the HOA office, weekdays 9 AM to 5 PM.',
      customAmounts: [{ lot: 'Phase 3, Lot 22', monthlyAmount: 200_000 }],
      billedMonths: 3,
      payments: [
        payment('Juan Cruz', 2, 150_000, 'gcash', 'SAMPLE-0001', 'approved'),
        payment('Juan Cruz', 1, 150_000, 'bank_transfer', 'SAMPLE-0002', 'approved'),
        payment('Juan Cruz', 0, 150_000, 'gcash', 'SAMPLE-0003', 'pending'),
        // Part of the PHP 2,000.00 this lot pays.
        payment('Ana Reyes', 2, 120_000, 'cash', 'CASH', 'approved'),
      ],
    },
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
    billing: {
      monthlyAmount: 80_000,
      partialPaymentsAllowed: false,
      paymentDetails: 'Made-up details for testing.\nCash: to the guard house, any day.',
      customAmounts: [],
      billedMonths: 2,
      payments: [
        payment('Maria Lopez', 1, 80_000, 'gcash', 'SAMPLE-0001', 'approved'),
        payment('Ana Cruz', 0, 80_000, 'gcash', 'SAMPLE-0002', 'pending'),
      ],
    },
  },
];
