import { Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { NotFoundError, UnauthenticatedError } from '../errors/app-errors.js';
import { AppLogger } from '../logging/app-logger.js';
import { AUDIT_ACTIONS } from './audit.js';
import { forgetSignInCode } from './sign-in-code.service.js';
import { LastAdminError, NotRemovedError } from './auth-errors.js';
import {
  accountCredentials,
  accounts,
  auditEntries,
  invites,
  linkTokens,
  type MembershipRole,
  memberships,
  sessions,
} from './auth.schema.js';
import { type Caller, placeIdOf } from './caller.js';
import { lockAccount } from './add-place.js';
import { ERASED_NAME } from './erased.js';
import {
  acrossHoasWithin,
  HoaData,
  HoaScope,
  type Owner,
  type OwnerData,
  type Transaction,
} from './hoa-scope.js';
import { peopleOf } from './people.js';
import { RemovalSteps } from './removal-steps.js';

/** Ends the email that stands in for an erased one. `.invalid` can never be a real address. */
export const ERASED_EMAIL_ENDING = '@erased.invalid';

/** Leaving an HOA (membership spec, "Removing someone from an HOA" and "Erasing personal details on request"). */
@Injectable()
export class LeavingService {
  constructor(
    private readonly scope: HoaScope,
    private readonly steps: RemovalSteps,
    private readonly logger: AppLogger,
  ) {}

  /**
   * Removes a member, a guard or an admin from the caller's HOA or estate. In one
   * transaction their place ends, and the other modules do their part
   * (`RemovalSteps`). When it was their last one, every device they use is signed
   * out too, and requests to join elsewhere that still wait are gone
   * (add-second-hoa, Decision 9). The caller is never told which of the two it was.
   * The account and its history stay. Removing someone twice changes nothing.
   */
  async remove(caller: Caller, memberId: number): Promise<void> {
    const removed = await this.scope.runForOwner(caller, async (data) => {
      const adminRole = data.owner.hoaId === null ? 'estate_admin' : 'hoa_admin';
      // Two admins who remove each other at the same moment queue here, so
      // the second one sees what the first did.
      const admins = await data.tx
        .select({ id: memberships.id })
        .from(memberships)
        .where(
          data.owns(memberships, eq(memberships.role, adminRole), eq(memberships.status, 'active')),
        )
        .orderBy(asc(memberships.id))
        .for('update');
      if (!admins.some(({ id }) => id === placeIdOf(caller))) {
        // The caller was removed while this request was on its way.
        throw new UnauthenticatedError();
      }

      const [person] = await data.tx
        .select({
          accountId: memberships.accountId,
          role: memberships.role,
          status: memberships.status,
        })
        .from(memberships)
        .where(peopleOf(data, eq(memberships.id, memberId)))
        .for('update');
      if (person === undefined) {
        throw new NotFoundError();
      }
      if (person.status === 'removed') {
        return undefined;
      }
      if (person.role === adminRole && admins.length === 1) {
        throw new LastAdminError();
      }

      await data.tx
        .update(memberships)
        .set({ status: 'removed', updatedAt: sql`now()` })
        .where(data.owns(memberships, eq(memberships.id, memberId)));
      const wasLastPlace = await acrossHoasWithin(data.tx, (tx) =>
        endAccessWithLastPlace(tx, person.accountId),
      );
      if (data instanceof HoaData) {
        await this.steps.run(data, { accountId: person.accountId, wasLastPlace });
      }
      await data.tx.insert(auditEntries).values({
        ...data.owner,
        actorAccountId: caller.accountId,
        action: AUDIT_ACTIONS.memberRemoved,
        targetType: 'account',
        targetId: person.accountId,
        details: { role: person.role },
      });
      return { accountId: person.accountId, ...data.owner };
    });
    if (removed !== undefined) {
      this.logger.event('member_removed', { ...removed, actorAccountId: caller.accountId });
    }
  }

  /** An admin erases the details of someone their HOA or estate removed. */
  async erase(caller: Caller, memberId: number): Promise<void> {
    await this.scope.runForOwner(caller, (data) => this.eraseIn(data, caller, memberId));
  }

  /** A Product Owner does the same in any HOA. */
  async eraseForSupport(caller: Caller, hoaId: number, memberId: number): Promise<void> {
    await this.scope.run(hoaId, (data) => this.eraseIn(data, caller, memberId));
  }

  /**
   * Takes the name, email and phone of someone away from this HOA or estate. The
   * rows stay, so history still points at someone. Erasing twice changes nothing.
   *
   * The account is erased with it, unless the person is still in another HOA.
   * Then only this HOA stops showing them (add-second-hoa, Decision 10). The
   * caller gets the same answer.
   */
  private async eraseIn(data: OwnerData, caller: Caller, memberId: number): Promise<void> {
    const { tx, owner } = data;
    const [person] = await tx
      .select({
        accountId: memberships.accountId,
        role: memberships.role,
        status: memberships.status,
        email: accounts.email,
        erasedAt: sql<Date | null>`coalesce(${memberships.erasedAt}, ${accounts.erasedAt})`,
      })
      .from(memberships)
      .innerJoin(accounts, eq(accounts.id, memberships.accountId))
      .where(peopleOf(data, eq(memberships.id, memberId)))
      .for('update');
    if (person === undefined) {
      throw new NotFoundError();
    }
    const { accountId, email } = person;
    if (person.status !== 'removed') {
      throw new NotRemovedError();
    }
    if (person.erasedAt !== null) {
      return;
    }
    // They may have come back since. A request with an unproven email does not
    // count: no admin can see it, and anyone could have made it.
    const [current] = await tx
      .select({ status: memberships.status, emailVerified: accounts.emailVerified })
      .from(memberships)
      .innerJoin(accounts, eq(accounts.id, memberships.accountId))
      .where(
        data.owns(
          memberships,
          eq(memberships.accountId, accountId),
          inArray(memberships.status, ['active', 'pending']),
        ),
      );
    if (current?.status === 'active' || current?.emailVerified === true) {
      throw new NotRemovedError();
    }
    await tx
      .delete(memberships)
      .where(
        data.owns(
          memberships,
          eq(memberships.accountId, accountId),
          eq(memberships.status, 'pending'),
        ),
      );

    // Every place they had here, so that none of them shows the person again.
    await tx
      .update(memberships)
      .set({ erasedAt: sql`now()` })
      .where(data.owns(memberships, eq(memberships.accountId, accountId)));
    const placeholder = `erased-${String(accountId)}${ERASED_EMAIL_ENDING}`;
    // A guard or an admin came through an invite, which holds their email too.
    await tx
      .update(invites)
      .set({ email: placeholder })
      .where(data.owns(invites, eq(invites.email, email), isNotNull(invites.acceptedAt)));
    await tx
      .delete(invites)
      .where(data.owns(invites, eq(invites.email, email), isNull(invites.acceptedAt)));
    await acrossHoasWithin(tx, (wide) =>
      eraseAccountWithoutPlace(wide, {
        accountId,
        email,
        placeholder,
        name: erasedNameOf(owner, person.role),
      }),
    );
    await tx.insert(auditEntries).values({
      ...owner,
      actorAccountId: caller.accountId,
      action: AUDIT_ACTIONS.detailsErased,
      targetType: 'account',
      targetId: accountId,
    });
    this.logger.event('member_details_erased', {
      accountId,
      ...owner,
      actorAccountId: caller.accountId,
    });
  }
}

/**
 * After a place was removed: when no other one is active, every session ends and
 * requests that still wait are gone. Says whether that was so.
 */
async function endAccessWithLastPlace(tx: Transaction, accountId: number): Promise<boolean> {
  const { places } = await lockAccount(tx, accountId);
  if (places.some(({ status }) => status === 'active')) {
    return false;
  }
  await tx.delete(sessions).where(eq(sessions.accountId, accountId));
  await tx
    .delete(memberships)
    .where(and(eq(memberships.accountId, accountId), eq(memberships.status, 'pending')));
  return true;
}

/** Does nothing while the person has a place somewhere. */
async function eraseAccountWithoutPlace(
  tx: Transaction,
  {
    accountId,
    email,
    placeholder,
    name,
  }: {
    readonly accountId: number;
    readonly email: string;
    readonly placeholder: string;
    readonly name: string;
  },
): Promise<void> {
  const { places } = await lockAccount(tx, accountId);
  if (places.length > 0) {
    return;
  }
  // An account must have an email of its own.
  await tx
    .update(accounts)
    .set({
      name,
      email: placeholder,
      phone: null,
      erasedAt: sql`now()`,
      updatedAt: sql`now()`,
    })
    .where(eq(accounts.id, accountId));
  // Another HOA that they left before may have invited them too.
  await tx
    .update(invites)
    .set({ email: placeholder })
    .where(and(eq(invites.email, email), isNotNull(invites.acceptedAt)));
  // The ways to sign in go too. A linked Google account names a person.
  await tx.delete(accountCredentials).where(eq(accountCredentials.ownerAccountId, accountId));
  await tx.delete(linkTokens).where(eq(linkTokens.value, String(accountId)));
  await forgetSignInCode(tx, accountId);
}

/** Nobody lives in an estate itself, so its history says what the person did there. */
function erasedNameOf({ hoaId }: Owner, role: MembershipRole): string {
  if (hoaId !== null) {
    return ERASED_NAME;
  }
  return role === 'estate_admin' ? 'Former admin' : 'Former guard';
}
