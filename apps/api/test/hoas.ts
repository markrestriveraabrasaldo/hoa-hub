import {
  hoas,
  lots,
  type MembershipRole,
  memberships,
  type Residency,
} from '../src/auth/auth.schema.js';
import type { Auth } from '../src/auth/auth.js';
import { createAccount, signInCookie } from './accounts.js';
import type { TestDatabase } from './test-database.js';

export interface TestHoa {
  readonly hoaId: number;
  readonly joinCode: string;
  readonly lotIds: readonly number[];
}

/** An HOA with these lots. */
export function createHoa(
  database: TestDatabase,
  name: string,
  lotNames: readonly string[] = [],
): Promise<TestHoa> {
  return database.across(async (tx) => {
    const [hoa] = await tx
      .insert(hoas)
      .values({ name })
      .returning({ hoaId: hoas.id, joinCode: hoas.joinCode });
    if (hoa === undefined) {
      throw new Error('The database did not return the new HOA.');
    }
    const created =
      lotNames.length === 0
        ? []
        : await tx
            .insert(lots)
            .values(lotNames.map((lotName) => ({ hoaId: hoa.hoaId, name: lotName })))
            .returning({ id: lots.id });
    return { ...hoa, lotIds: created.map((lot) => lot.id) };
  });
}

/** Someone with an active place in an HOA or an estate, signed in. A member needs a lot. */
export async function signedInAs(
  database: TestDatabase,
  auth: Auth,
  person: { name: string; role: MembershipRole; lotId?: number } & (
    { hoaId: number } | { estateId: number }
  ),
): Promise<{ accountId: number; email: string; cookie: string }> {
  const account = await createAccount(auth, database.db, person.name);
  await database.across((tx) =>
    tx.insert(memberships).values({
      accountId: account.accountId,
      ...('hoaId' in person ? { hoaId: person.hoaId } : { estateId: person.estateId }),
      role: person.role,
      status: 'active',
      ...(person.lotId === undefined ? {} : { lotId: person.lotId, residency: 'owner' as const }),
    }),
  );
  return { ...account, cookie: await signInCookie(auth, account.email) };
}

/** Someone who asked to join an HOA. Their email is verified unless told otherwise. */
export async function requestedBy(
  database: TestDatabase,
  auth: Auth,
  person: {
    name: string;
    hoaId: number;
    lotId: number | undefined;
    residency?: Residency;
    verified?: boolean;
    requestedAt?: Date;
  },
): Promise<{ accountId: number; email: string; requestId: number }> {
  const account = await createAccount(auth, database.db, person.name, {
    verified: person.verified ?? true,
  });
  const [request] = await database.across((tx) =>
    tx
      .insert(memberships)
      .values({
        accountId: account.accountId,
        hoaId: person.hoaId,
        role: 'hoa_member',
        status: 'pending',
        lotId: person.lotId ?? 0,
        residency: person.residency ?? 'owner',
        ...(person.requestedAt === undefined ? {} : { createdAt: person.requestedAt }),
      })
      .returning({ id: memberships.id }),
  );
  return { ...account, requestId: request?.id ?? 0 };
}

/** Gives an account a place in another HOA too, as if an admin there had approved it. */
export async function alsoIn(
  database: TestDatabase,
  accountId: number,
  place: {
    readonly hoaId: number;
    readonly role: MembershipRole;
    readonly lotId?: number;
    readonly status?: 'active' | 'pending';
  },
): Promise<number> {
  const [added] = await database.across((tx) =>
    tx
      .insert(memberships)
      .values({
        status: 'active',
        ...place,
        accountId,
        ...(place.lotId === undefined ? {} : { residency: 'owner' as const }),
      })
      .returning({ id: memberships.id }),
  );
  return added?.id ?? 0;
}
