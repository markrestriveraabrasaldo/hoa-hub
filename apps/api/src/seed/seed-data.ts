import type { Residency } from '../auth/auth.schema.js';
import type { GateEventKind, GateKind, PassType } from '../gate-pass/gate-pass.schema.js';
import type { Position } from '../map/geometry.js';
import type { PlaceType } from '../map/map.schema.js';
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
 * - The maps are on the slopes of Mount Arayat, a national park with no homes,
 *   so no lot, street or plan can be taken for a real one.
 * - Nobody has a phone number. There is no range of phone numbers set aside
 *   for examples, so any number we made up could belong to someone.
 */
export const SEED_EMAIL_DOMAIN = 'hoa-hub.test';

/**
 * Every seeded account signs in with this password. It is public, which is
 * why the seed only runs against a database on this computer.
 */
export const SEED_PASSWORD = 'hoa-hub-local-only';

/** The key of every seeded admin's sign-in code, to add to an authenticator app. Public, like the password. */
export const SEED_CODE_KEY = 'HOAHUBLOCALONLYNOTASECRETKEY2345';

/**
 * The cookie of a browser that every seeded admin trusts, so that the
 * end-to-end tests are not asked for a code each time.
 */
export const SEED_BROWSER = 'hoa-hub-local-only-browser';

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

/** Metres east and north of the middle of an HOA's map. */
export type Metres = readonly [east: number, north: number];

export interface SeedMapLot {
  /** The name of one of this HOA's lots. */
  readonly lot: string;
  readonly street: string;
  /** The middle of the lot. */
  readonly at: Metres;
  /** A `pin` is a lot that has not been traced yet. */
  readonly drawnAs: 'shape' | 'pin';
}

export interface SeedPlace {
  readonly type: PlaceType;
  readonly name: string;
  readonly at: Metres;
  readonly openingHours?: string;
  readonly note?: string;
  readonly isMainGate?: boolean;
}

export interface SeedRoad {
  readonly name: string;
  readonly line: readonly Metres[];
}

export interface SeedMap {
  readonly middle: Position;
  readonly lots: readonly SeedMapLot[];
  readonly places: readonly SeedPlace[];
  readonly roads: readonly SeedRoad[];
  /** Draws a made-up plan of the map and puts it under the lots. */
  readonly hasPlan: boolean;
}

export interface SeedVillage {
  readonly name: string;
  /** The name of its estate. Empty for a village by itself. */
  readonly estate: string | null;
  readonly phases: readonly string[];
}

export interface SeedGate {
  readonly name: string;
  readonly kind: GateKind;
  /** Villages, or phases such as `Greenfield Village, Phase 1`. */
  readonly covers: readonly string[];
  /** The names of guards of the same HOA or estate. */
  readonly guards: readonly string[];
}

export interface SeedEstate {
  readonly name: string;
  readonly admins: readonly SeedPerson[];
  readonly security: readonly SeedPerson[];
  readonly gates: readonly SeedGate[];
}

/** A pass that is over, for a visit of six hours at most. */
export interface SeedPass {
  /** The name of the member who made it. */
  readonly by: string;
  readonly visitorName: string;
  readonly type: PassType;
  readonly people: number;
  readonly daysAgo: number;
  readonly isCancelled: boolean;
  readonly events: readonly {
    readonly kind: GateEventKind;
    readonly gate: string;
    readonly guard: string;
    /** Minutes after the pass started. */
    readonly after: number;
  }[];
}

export interface SeedHoa {
  readonly name: string;
  /** The village it owns, or the one phase, such as `WC Village 3, Phase 3A`. */
  readonly area: string;
  readonly gates: readonly SeedGate[];
  /** In a village with phases, the name of a lot starts with its phase. */
  readonly lots: readonly string[];
  readonly admins: readonly SeedPerson[];
  readonly security: readonly SeedPerson[];
  readonly members: readonly SeedMember[];
  readonly billing: SeedBilling;
  /** The map its members see. Lots that are not on it are "not on map". */
  readonly map: SeedMap;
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

const BLOCKS_ACROSS = 5;
const BLOCKS_UP = 10;
const LOTS_PER_BLOCK = 40;
const BLOCK_WIDTH = 220;
const BLOCK_HEIGHT = 55;

/** Fifty blocks of 40 lots, each block two rows back to back between two streets. */
const largeBlocks = Array.from({ length: BLOCKS_ACROSS * BLOCKS_UP }, (_, block) => ({
  number: block + 1,
  east: (block % BLOCKS_ACROSS) * BLOCK_WIDTH - (BLOCKS_ACROSS * BLOCK_WIDTH) / 2,
  north: Math.floor(block / BLOCKS_ACROSS) * BLOCK_HEIGHT - (BLOCKS_UP * BLOCK_HEIGHT) / 2,
  streetBelow: Math.floor(block / BLOCKS_ACROSS) + 1,
}));

const largeMapLots: readonly SeedMapLot[] = largeBlocks.flatMap(
  ({ number, east, north, streetBelow }) =>
    Array.from({ length: LOTS_PER_BLOCK }, (_, lot) => {
      const row = Math.floor(lot / (LOTS_PER_BLOCK / 2));
      return {
        lot: `Block ${number}, Lot ${lot + 1}`,
        street: `Test Street ${streetBelow + row}`,
        at: [east + 15 + (lot % (LOTS_PER_BLOCK / 2)) * 10, north + 17 + row * 21] as const,
        drawnAs: 'shape' as const,
      };
    }),
);

const largeEdge = (BLOCKS_ACROSS * BLOCK_WIDTH) / 2;
const largeTop = (BLOCKS_UP * BLOCK_HEIGHT) / 2;
const largeRoads: SeedMap['roads'] = [
  ...Array.from({ length: BLOCKS_UP + 1 }, (_, street) => {
    const north = street * BLOCK_HEIGHT - largeTop;
    return {
      name: `Test Street ${street + 1}`,
      line: [
        [-largeEdge, north],
        [largeEdge, north],
      ] as const,
    };
  }),
  ...Array.from({ length: BLOCKS_ACROSS + 1 }, (_, avenue) => {
    const east = avenue * BLOCK_WIDTH - largeEdge;
    return {
      name: `Test Avenue ${avenue + 1}`,
      line: [
        [east, -largeTop],
        [east, largeTop],
      ] as const,
    };
  }),
];

/** Every village: one HOA with phases, one that three HOAs share, and one with no estate. */
export const SEED_VILLAGES: readonly SeedVillage[] = [
  {
    name: 'Greenfield Village',
    estate: 'Greenwoods Estate',
    phases: ['Phase 1', 'Phase 2', 'Phase 3'],
  },
  {
    name: 'WC Village 3',
    estate: 'Greenwoods Estate',
    phases: ['Phase 3A', 'Phase 3B', 'Phase 3C'],
  },
  { name: 'Two Thousand Lots Estate', estate: null, phases: [] },
];

export const SEED_ESTATES: readonly SeedEstate[] = [
  {
    name: 'Greenwoods Estate',
    admins: [person('Rosa Garcia')],
    security: [person('Nilo Garcia'), person('Dan Flores')],
    gates: [
      {
        name: 'East Outer Gate',
        kind: 'outer',
        covers: ['Greenfield Village', 'WC Village 3'],
        guards: ['Nilo Garcia'],
      },
      {
        name: 'West Outer Gate',
        kind: 'outer',
        covers: ['Greenfield Village', 'WC Village 3'],
        guards: ['Nilo Garcia'],
      },
      {
        name: 'WC Shared Gate',
        kind: 'village',
        covers: ['WC Village 3'],
        guards: ['Dan Flores'],
      },
    ],
  },
];

export const SEED_PASSES: readonly SeedPass[] = [
  {
    by: 'Juan Cruz',
    visitorName: 'Lola Remy',
    type: 'guest',
    people: 2,
    daysAgo: 1,
    isCancelled: false,
    events: [
      { kind: 'check_in', gate: 'East Outer Gate', guard: 'Nilo Garcia', after: 12 },
      { kind: 'check_in', gate: 'North Gate', guard: 'Rico Santos', after: 19 },
      { kind: 'check_out', gate: 'North Gate', guard: 'Rico Santos', after: 204 },
    ],
  },
  {
    by: 'Juan Cruz',
    visitorName: 'Aircon cleaner',
    type: 'service',
    people: 1,
    daysAgo: 4,
    isCancelled: false,
    events: [{ kind: 'check_in', gate: 'North Gate', guard: 'Rico Santos', after: 31 }],
  },
  {
    by: 'Juan Cruz',
    visitorName: 'Carlo Diaz',
    type: 'guest',
    people: 4,
    daysAgo: 6,
    isCancelled: true,
    events: [],
  },
];

/** Two HOAs, so that every check that one HOA cannot see another has data to use. */
export const TWO_SEED_HOAS: readonly SeedHoa[] = [
  {
    name: 'Greenfield Village',
    area: 'Greenfield Village',
    gates: [
      {
        name: 'North Gate',
        kind: 'village',
        covers: ['Greenfield Village, Phase 1', 'Greenfield Village, Phase 2'],
        guards: ['Rico Santos'],
      },
      {
        name: 'South Gate',
        kind: 'village',
        covers: ['Greenfield Village, Phase 3'],
        guards: ['Rico Santos'],
      },
    ],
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
    map: {
      middle: [120.735, 15.205],
      // One lot is still a pin.
      lots: [
        { lot: 'Phase 1, Lot 4', street: 'Acacia Street', at: [-30, 18], drawnAs: 'shape' },
        { lot: 'Phase 2, Lot 14', street: 'Acacia Street', at: [-18, 18], drawnAs: 'shape' },
        { lot: 'Phase 3, Lot 22', street: 'Narra Street', at: [-30, -18], drawnAs: 'shape' },
        { lot: 'Phase 3, Lot 31', street: 'Narra Street', at: [-18, -18], drawnAs: 'pin' },
      ],
      places: [
        { type: 'gate', name: 'North Gate', at: [-60, 0], isMainGate: true },
        { type: 'gate', name: 'South Gate', at: [60, 0] },
        {
          type: 'clubhouse',
          name: 'Clubhouse',
          at: [30, 20],
          openingHours: '8 AM to 9 PM, every day',
          note: 'Made-up note: ask the guard for the key.',
        },
        { type: 'playground', name: 'Playground', at: [30, -20] },
      ],
      roads: [
        {
          name: 'Acacia Street',
          line: [
            [-60, 0],
            [0, 0],
            [60, 0],
          ],
        },
        {
          name: 'Clubhouse Road',
          line: [
            [0, 0],
            [0, 35],
          ],
        },
      ],
      hasPlan: true,
    },
  },
  {
    name: 'WC-3A',
    area: 'WC Village 3, Phase 3A',
    // Its visitors come through the estate's shared gate.
    gates: [],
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
    map: {
      middle: [120.75, 15.195],
      // Lot 12 is left out, to be listed as "not on map".
      lots: [
        { lot: 'Lot 2', street: 'Ipil Street', at: [-10, 18], drawnAs: 'shape' },
        { lot: 'Lot 9', street: 'Ipil Street', at: [2, 18], drawnAs: 'shape' },
      ],
      places: [
        { type: 'gate', name: 'Main Gate', at: [-40, 0], isMainGate: true },
        { type: 'court', name: 'Basketball Court', at: [20, -20] },
      ],
      roads: [
        {
          name: 'Ipil Street',
          line: [
            [-40, 0],
            [40, 0],
          ],
        },
      ],
      hasPlan: true,
    },
  },
];

/** The most lots the map has to stay smooth with. */
const LARGE_SEED_HOA: SeedHoa = {
  name: 'Two Thousand Lots Estate',
  area: 'Two Thousand Lots Estate',
  gates: [
    {
      name: 'Main Gate',
      kind: 'village',
      covers: ['Two Thousand Lots Estate'],
      guards: ['Leo Ramos'],
    },
  ],
  lots: largeMapLots.map(({ lot }) => lot),
  admins: [person('Nora Diaz')],
  security: [person('Leo Ramos')],
  members: [
    { ...person('Paolo Reyes'), lot: 'Block 1, Lot 1', residency: 'owner', status: 'active' },
    { ...person('Carla Lim'), lot: 'Block 50, Lot 40', residency: 'tenant', status: 'active' },
  ],
  billing: {
    monthlyAmount: 100_000,
    partialPaymentsAllowed: true,
    paymentDetails: 'Made-up details for testing.\nCash: at the HOA office.',
    customAmounts: [],
    billedMonths: 1,
    payments: [payment('Paolo Reyes', 0, 100_000, 'gcash', 'SAMPLE-0001', 'approved')],
  },
  map: {
    middle: [120.742, 15.18],
    lots: largeMapLots,
    places: [
      { type: 'gate', name: 'Main Gate', at: [-largeEdge, 0], isMainGate: true },
      { type: 'park', name: 'Park', at: [largeEdge + 30, 0] },
    ],
    roads: largeRoads,
    hasPlan: false,
  },
};

/** A small HOA beside WC-3A, in a phase of its own. It has no guards: the estate runs the shared gate. */
function neighbourOfWc3a(
  phase: string,
  middle: Position,
  adminName: string,
  memberName: string,
): SeedHoa {
  return {
    name: `WC-${phase}`,
    area: `WC Village 3, Phase ${phase}`,
    gates: [],
    lots: ['Lot 1', 'Lot 2'],
    admins: [person(adminName)],
    security: [],
    members: [{ ...person(memberName), lot: 'Lot 1', residency: 'owner', status: 'active' }],
    billing: {
      monthlyAmount: 80_000,
      partialPaymentsAllowed: false,
      paymentDetails: 'Made-up details for testing.\nCash: to the guard house, any day.',
      customAmounts: [],
      billedMonths: 1,
      payments: [],
    },
    map: {
      middle,
      lots: [
        { lot: 'Lot 1', street: 'Molave Street', at: [-10, 18], drawnAs: 'shape' },
        { lot: 'Lot 2', street: 'Molave Street', at: [2, 18], drawnAs: 'shape' },
      ],
      places: [{ type: 'gate', name: 'WC Shared Gate', at: [-40, 0], isMainGate: true }],
      roads: [
        {
          name: 'Molave Street',
          line: [
            [-40, 0],
            [40, 0],
          ],
        },
      ],
      hasPlan: false,
    },
  };
}

/** Every HOA that `pnpm db:seed` adds. */
export const SEED_HOAS: readonly SeedHoa[] = [
  ...TWO_SEED_HOAS,
  LARGE_SEED_HOA,
  neighbourOfWc3a('3B', [120.752, 15.195], 'Carlo Mendoza', 'Elena Ramos'),
  neighbourOfWc3a('3C', [120.754, 15.195], 'Grace Torres', 'Luis Santos'),
];
