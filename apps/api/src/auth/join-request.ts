import { and, desc, eq, gt, like, lt, sql } from 'drizzle-orm';
import { addPlace, lockAccount } from './add-place.js';
import {
  EmailHasAccountError,
  JoinLinkNotValidError,
  NoActivePlaceError,
  TooManySignUpsError,
} from './auth-errors.js';
import {
  accountCredentials,
  accounts,
  hoas,
  linkTokens,
  memberships,
  sessions,
  signUpAttempts,
} from './auth.schema.js';
import type { HomeInput } from './auth-input.js';
import { HoaData, type Transaction } from './hoa-scope.js';
import { EMAIL_RESEND_WAIT_SECONDS } from './link-tokens.js';
import { lotForSignUp } from './lots.service.js';
import { savePasswordHash } from './password-credential.js';

/** Sign-ups allowed from one network address in an hour (membership spec, "Too many sign-ups"). */
export const SIGN_UPS_PER_HOUR = 10;

/** How the auth library marks a Google account in `account_credentials`. */
const GOOGLE_CREDENTIAL = 'google';

/** Which HOA someone asks to join, as whom, and from where. */
export interface JoinRequest extends HomeInput {
  /** The code in the join link. It is all that names the HOA. */
  readonly joinCode: string;
  /** From `networkHash`. */
  readonly networkHash: string;
}

/** The person asking. Google has already checked the email of someone who comes from there. */
export type Applicant = { readonly name: string; readonly email: string } & (
  { readonly passwordHash: string } | { readonly googleId: string }
);

export type JoinRequestResult =
  /** The request exists. */
  | { readonly outcome: 'requested'; readonly accountId: number; readonly hoaId: number }
  /** The email already has an account, so nothing changed. */
  | {
      readonly outcome: 'has_account';
      readonly accountId: number;
      readonly hoaId: number;
      /** True when that account is in the HOA they are asking to join. */
      readonly inThisHoa: boolean;
    };

/**
 * Signs a resident up (membership spec, "Member sign-up through a join
 * link"): one account and one pending membership, or neither. Used for both a
 * password and Google.
 *
 * The role is always a member and the status always pending, whatever the
 * request held (design Decision 3).
 *
 * `tx` must be a transaction across all HOAs: nobody is signed in, and the
 * email may belong to an account in another HOA.
 */
export async function requestToJoin(
  tx: Transaction,
  request: JoinRequest,
  applicant: Applicant,
): Promise<JoinRequestResult> {
  const { hoa, lot } = await openJoinLink(tx, request);

  const details = { name: applicant.name, phone: request.phone };
  const emailVerified = 'googleId' in applicant;
  const [created] = await tx
    .insert(accounts)
    .values({ ...details, email: applicant.email, emailVerified })
    .onConflictDoNothing({ target: accounts.email })
    .returning({ id: accounts.id });

  let accountId = created?.id;
  if (accountId === undefined) {
    const existing = await findExisting(tx, applicant.email, { hoaId: hoa.id, estateId: null });
    if (existing.state === 'taken') {
      return {
        outcome: 'has_account',
        accountId: existing.accountId,
        hoaId: hoa.id,
        inThisHoa: existing.hoaIds.includes(hoa.id),
      };
    }
    accountId = existing.accountId;
    if (existing.state === 'just_asked' && !emailVerified) {
      // A form sent twice. The first one stands, and so does the link it sent.
      return { outcome: 'requested', accountId, hoaId: hoa.id };
    }
    await startOver(tx, accountId);
    await tx
      .update(accounts)
      .set({
        // Someone the HOA removed keeps the name its history knows them by.
        ...(existing.wasRemoved ? {} : { name: applicant.name }),
        // Their phone changes only once the email is proved. Before that,
        // anyone who knows the email could change it.
        ...(existing.wasRemoved && !emailVerified ? {} : { phone: request.phone }),
        emailVerified,
        failedSignInCount: 0,
        lockedUntil: null,
        updatedAt: sql`now()`,
      })
      .where(eq(accounts.id, accountId));
  }

  if ('googleId' in applicant) {
    const [linked] = await tx
      .insert(accountCredentials)
      .values({
        ownerAccountId: accountId,
        providerId: GOOGLE_CREDENTIAL,
        providerAccountId: applicant.googleId,
      })
      .onConflictDoNothing()
      .returning({ id: accountCredentials.id });
    if (linked === undefined) {
      // This Google account already signs in to an account with another email.
      throw new EmailHasAccountError();
    }
  } else {
    await savePasswordHash(tx, accountId, applicant.passwordHash);
  }
  await addPlace(tx, {
    accountId,
    hoaId: hoa.id,
    estateId: null,
    role: 'hoa_member',
    status: 'pending',
    lotId: lot.id,
    residency: request.residency,
  });
  return { outcome: 'requested', accountId, hoaId: hoa.id };
}

/** Where a signed-in person lives in the HOA they ask to join. The rest is in their account. */
export type SecondJoinRequest = Omit<JoinRequest, 'phone'>;

/**
 * The same for someone who is signed in and has an HOA already
 * (add-second-hoa, Decision 7). No account is made and none is changed. Asked
 * twice, such as after the connection dropped, there is one request.
 *
 * `tx` must be a transaction across all HOAs: it is about another HOA than the
 * one that is open.
 */
export async function requestToJoinAnother(
  tx: Transaction,
  request: SecondJoinRequest,
  accountId: number,
): Promise<{ readonly hoaId: number }> {
  const { hoa, lot } = await openJoinLink(tx, request);
  const { places, isProductOwner } = await lockAccount(tx, accountId);
  const here = places.find(({ hoaId }) => hoaId === hoa.id);
  if (here?.status === 'pending') {
    return { hoaId: hoa.id };
  }
  if (!isProductOwner && here === undefined && !places.some(({ status }) => status === 'active')) {
    throw new NoActivePlaceError();
  }
  await addPlace(tx, {
    accountId,
    hoaId: hoa.id,
    estateId: null,
    role: 'hoa_member',
    status: 'pending',
    lotId: lot.id,
    residency: request.residency,
  });
  return { hoaId: hoa.id };
}

/** The HOA of the link and the lot in it. Counts the try, so nobody asks without end. */
async function openJoinLink(
  tx: Transaction,
  { joinCode, lotId, networkHash }: Pick<JoinRequest, 'joinCode' | 'lotId' | 'networkHash'>,
) {
  const [hoa] = await tx
    .select({ id: hoas.id })
    .from(hoas)
    .where(eq(hoas.joinCode, joinCode))
    .limit(1);
  if (hoa === undefined) {
    throw new JoinLinkNotValidError();
  }
  const lot = await lotForSignUp(new HoaData(tx, hoa.id), lotId);
  await countSignUp(tx, networkHash);
  return { hoa, lot };
}

/** Refuses the 11th sign-up in an hour. Counts every one, so the refusal says nothing about the email. */
async function countSignUp(tx: Transaction, hash: string): Promise<void> {
  // Sign-ups from one address queue here, so many at once cannot slip past the count.
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${hash}, 0))`);
  await tx
    .delete(signUpAttempts)
    .where(lt(signUpAttempts.createdAt, sql`now() - interval '1 hour'`));
  if (
    (await tx.$count(signUpAttempts, eq(signUpAttempts.networkHash, hash))) >= SIGN_UPS_PER_HOUR
  ) {
    throw new TooManySignUpsError();
  }
  await tx.insert(signUpAttempts).values({ networkHash: hash });
}

export type ExistingAccount =
  /** `hoaIds` are the HOAs it is in or asked to join. */
  | { readonly state: 'taken'; readonly accountId: number; readonly hoaIds: readonly number[] }
  /** Signed up less than a minute ago and has not opened the link yet. */
  | ({ readonly state: 'just_asked' } & CanComeBack)
  /** Its request was rejected or expired, this HOA or estate removed the person, or nobody ever proved the email is theirs. */
  | ({ readonly state: 'can_start_over' } & CanComeBack);

interface CanComeBack {
  readonly accountId: number;
  readonly wasRemoved: boolean;
  /** Whether the email was ever proved to be theirs. */
  readonly isProven: boolean;
}

/**
 * The account that has this email, as someone who wants to join this HOA or
 * estate finds it. Locks it until the transaction ends.
 *
 * Only one that removed a person can take them back this way, and only when no
 * other still has them. Whoever is in an HOA signs in instead, and asks from
 * there (`requestToJoinAnother`).
 */
export async function findExisting(
  tx: Transaction,
  email: string,
  owner: { readonly hoaId: number | null; readonly estateId: number | null },
): Promise<ExistingAccount> {
  const [account] = await tx
    .select({
      id: accounts.id,
      emailVerified: accounts.emailVerified,
      isProductOwner: accounts.isProductOwner,
    })
    .from(accounts)
    .where(eq(accounts.email, email))
    .for('update');
  if (account === undefined) {
    throw new Error('The account that has this email is gone.');
  }
  const accountId = account.id;
  const places = await tx
    .select({
      hoaId: memberships.hoaId,
      estateId: memberships.estateId,
      status: memberships.status,
    })
    .from(memberships)
    .where(eq(memberships.accountId, accountId))
    .orderBy(desc(memberships.id));

  const removedFrom = places.filter(({ status }) => status === 'removed');
  const wasRemovedElsewhereOnly =
    removedFrom.length > 0 &&
    !removedFrom.some(
      ({ hoaId, estateId }) => hoaId === owner.hoaId && estateId === owner.estateId,
    );
  const has = (one: (typeof places)[number]['status']): boolean =>
    places.some(({ status }) => status === one);
  const maySignUpAgain = places.length > 0 && !has('active') && !has('pending');
  // Without this, anyone could keep a resident out by signing up with their
  // address first, or wait inside the account until the resident verifies it.
  const unproven = !account.emailVerified && !has('active');
  if (account.isProductOwner || wasRemovedElsewhereOnly || !(maySignUpAgain || unproven)) {
    return {
      state: 'taken',
      accountId,
      hoaIds: places.flatMap(({ hoaId, status }) =>
        hoaId !== null && (status === 'active' || status === 'pending') ? [hoaId] : [],
      ),
    };
  }
  const recentLinks = await tx.$count(
    linkTokens,
    and(
      eq(linkTokens.value, String(accountId)),
      like(linkTokens.identifier, 'verify-email:%'),
      gt(linkTokens.createdAt, sql`now() - make_interval(secs => ${EMAIL_RESEND_WAIT_SECONDS})`),
    ),
  );
  return {
    state: recentLinks > 0 ? 'just_asked' : 'can_start_over',
    accountId,
    wasRemoved: removedFrom.length > 0,
    isProven: account.emailVerified,
  };
}

/** Takes away every way into the account, and a request no admin has seen. */
export async function startOver(tx: Transaction, accountId: number): Promise<void> {
  await tx.delete(sessions).where(eq(sessions.accountId, accountId));
  await tx.delete(linkTokens).where(eq(linkTokens.value, String(accountId)));
  await tx.delete(accountCredentials).where(eq(accountCredentials.ownerAccountId, accountId));
  await tx
    .delete(memberships)
    .where(and(eq(memberships.accountId, accountId), eq(memberships.status, 'pending')));
}
