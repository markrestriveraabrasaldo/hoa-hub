import { createHash } from 'node:crypto';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import { and, asc, eq, inArray, ne, type SQL, sql } from 'drizzle-orm';
import type { Caller, CallerMembership } from '../auth/caller.js';
import { HoaScope, type Transaction } from '../auth/hoa-scope.js';
import { type NewPassword, PasswordSteps } from '../auth/password-steps.js';
import { RemovalSteps } from '../auth/removal-steps.js';
import { SignOutSteps } from '../auth/sign-out-steps.js';
import { ForbiddenError, InvalidInputError } from '../errors/app-errors.js';
import { AppLogger } from '../logging/app-logger.js';
import { carrierAddress } from './push-address.js';
import { PushDeliveryService } from './push-delivery.service.js';
import { PushKeys } from './push-keys.js';
import { FEATURE_OF_GROUP, GROUPS_OF_ROLE } from './push-text.js';
import { type PushGroup, pushChoices, pushDevices } from './push.schema.js';

/** More than this, and the device that was not used for the longest goes (Decision 10). */
export const DEVICES_ALLOWED = 5;

/** What a browser gives when notifications are allowed on it. */
export interface DeviceInput {
  readonly address: string;
  readonly p256dh: string;
  readonly auth: string;
  /** The device turns itself on again, after a new server key or a changed password. It gets no first notification. */
  readonly again: boolean;
}

/** What the Account page shows. Never a list of devices, and never anyone else's. */
export interface PushState {
  /** The public key of the server, for the browser to turn a device on with. */
  readonly key: string;
  /** Whether the device that asks is on. */
  readonly isThisOn: boolean;
  /** On how many devices of the person notifications are on. */
  readonly devices: number;
  /** The groups this person can get, and whether each is on. */
  readonly groups: readonly { readonly group: PushGroup; readonly isOn: boolean }[];
}

/**
 * The devices a person turned notifications on for, and the groups they turned
 * off (add-phone-notifications). Everything here is the caller's own: a device
 * is always saved for whoever is signed in, and no route names another person.
 */
@Injectable()
export class PushDevicesService implements OnModuleInit {
  constructor(
    private readonly scope: HoaScope,
    private readonly keys: PushKeys,
    private readonly delivery: PushDeliveryService,
    private readonly removal: RemovalSteps,
    private readonly newPassword: PasswordSteps,
    private readonly signingOut: SignOutSteps,
    private readonly logger: AppLogger,
  ) {}

  onModuleInit(): void {
    this.removal.add(async ({ tx }, { accountId, wasLastPlace }) => {
      // A phone belongs to the account, and goes on with the news of their other HOA.
      if (wasLastPlace) {
        await tx.delete(pushDevices).where(eq(pushDevices.accountId, accountId));
      }
    });
    this.newPassword.add(turnOffOthers);
    this.signingOut.add(async (tx, { accountId, deviceAddress }) => {
      await tx.delete(pushDevices).where(isDeviceOf(accountId, deviceAddress));
    });
  }

  /** `address` is the one of the device that asks, when it has one. */
  state(caller: Caller, address: string | undefined): Promise<PushState> {
    const membership = ownMembership(caller);
    return this.scope.runFor(caller, async (data) => {
      const { tx } = data;
      const own = eq(pushDevices.accountId, caller.accountId);
      const off = await tx
        .select({ group: pushChoices.groupOff })
        .from(pushChoices)
        .where(data.owns(pushChoices, eq(pushChoices.membershipId, membership.id)));
      return {
        key: this.keys.publicKey,
        isThisOn:
          address !== undefined &&
          (await tx.$count(pushDevices, and(own, eq(pushDevices.addressHash, hashOf(address))))) >
            0,
        devices: await tx.$count(pushDevices, own),
        groups: groupsOf(membership).map((group) => ({
          group,
          isOn: !off.some((choice) => choice.group === group),
        })),
      };
    });
  }

  /** Saves the device for the caller. A device that was someone else's is theirs no more. */
  async turnOn(caller: Caller, input: DeviceInput, now = new Date()): Promise<void> {
    const membership = ownMembership(caller);
    const address = carrierAddress(input.address);
    if (address === undefined) {
      throw new InvalidInputError([
        { field: 'address', message: 'This browser cannot get notifications from this app.' },
      ]);
    }
    const saved = await this.scope.runFor(caller, async ({ tx }) => {
      // One at a time for a person, so two devices at once cannot both be the fifth.
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtextextended(${`push:${String(caller.accountId)}`}, 0))`,
      );
      const addressHash = hashOf(address.href);
      const [before] = await tx
        .select({ id: pushDevices.id, accountId: pushDevices.accountId })
        .from(pushDevices)
        .where(eq(pushDevices.addressHash, addressHash));
      const keys = { p256dh: input.p256dh, auth: input.auth };
      if (before?.accountId === caller.accountId) {
        await tx.update(pushDevices).set(keys).where(eq(pushDevices.id, before.id));
        return { id: before.id, isNew: false };
      }
      if (before !== undefined) {
        // A shared phone: what waited for the person before is never sent to it.
        await tx.delete(pushDevices).where(eq(pushDevices.id, before.id));
      }
      const [device] = await tx
        .insert(pushDevices)
        .values({
          accountId: caller.accountId,
          address: address.href,
          addressHash,
          ...keys,
          lastUsedAt: now,
        })
        .returning({ id: pushDevices.id });
      if (device === undefined) {
        throw new Error('The device was not saved.');
      }
      const others = await tx
        .select({ id: pushDevices.id })
        .from(pushDevices)
        .where(and(eq(pushDevices.accountId, caller.accountId), ne(pushDevices.id, device.id)))
        .orderBy(asc(pushDevices.lastUsedAt), asc(pushDevices.id));
      const tooMany = others.slice(0, Math.max(0, others.length + 1 - DEVICES_ALLOWED));
      if (tooMany.length > 0) {
        await tx.delete(pushDevices).where(
          inArray(
            pushDevices.id,
            tooMany.map(({ id }) => id),
          ),
        );
      }
      return { id: device.id, isNew: true };
    });
    this.logger.event('push_device_on', { accountId: caller.accountId, deviceId: saved.id });
    if (saved.isNew && !input.again) {
      this.delivery.welcomeSoon(saved.id, membership.hoaName);
    }
  }

  /** The switch of this device. An address that is not the caller's changes nothing. */
  async turnOff(caller: Caller, address: string): Promise<void> {
    ownMembership(caller);
    await this.scope.runFor(caller, ({ tx }) =>
      tx.delete(pushDevices).where(isDeviceOf(caller.accountId, address)),
    );
    this.logger.event('push_device_off', { accountId: caller.accountId });
  }

  /** Every device of the caller, also a phone they no longer have. */
  async turnOffEverywhere(caller: Caller): Promise<void> {
    ownMembership(caller);
    await this.scope.runFor(caller, ({ tx }) =>
      tx.delete(pushDevices).where(eq(pushDevices.accountId, caller.accountId)),
    );
    this.logger.event('push_devices_off', { accountId: caller.accountId });
  }

  /** A group counts for all devices of the caller. Only a group the caller can get. */
  async setGroup(caller: Caller, group: PushGroup, isOn: boolean): Promise<void> {
    const membership = ownMembership(caller);
    if (!groupsOf(membership).includes(group)) {
      throw new ForbiddenError();
    }
    await this.scope.runFor(caller, async (data) => {
      const own = and(eq(pushChoices.membershipId, membership.id), eq(pushChoices.groupOff, group));
      await (isOn
        ? data.tx.delete(pushChoices).where(data.owns(pushChoices, own))
        : data.tx
            .insert(pushChoices)
            .values({ hoaId: data.hoaId, membershipId: membership.id, groupOff: group })
            .onConflictDoNothing());
    });
    this.logger.event('push_group_changed', { membershipId: membership.id, group, isOn });
  }
}

/** With a new password, only the device that changed it stays on (Decision 10). */
async function turnOffOthers(
  tx: Transaction,
  { accountId, deviceAddress }: NewPassword,
): Promise<void> {
  await tx
    .delete(pushDevices)
    .where(
      and(
        eq(pushDevices.accountId, accountId),
        deviceAddress === undefined
          ? undefined
          : ne(pushDevices.addressHash, hashOf(deviceAddress)),
      ),
    );
}

/** This device, if it is theirs. */
function isDeviceOf(accountId: number, address: string): SQL | undefined {
  return and(eq(pushDevices.accountId, accountId), eq(pushDevices.addressHash, hashOf(address)));
}

/** How a device is found again. An address is too long to be unique by itself. */
function hashOf(address: string): string {
  // The address as the parser writes it, so the same device is the same row however it was typed.
  const parsed = URL.canParse(address) ? new URL(address).href : address;
  return createHash('sha256').update(parsed).digest('hex');
}

/** The groups a person can get: those of their role, while the HOA has the feature. */
function groupsOf({ role, features }: CallerMembership): readonly PushGroup[] {
  return GROUPS_OF_ROLE[role].filter((group) => features.includes(FEATURE_OF_GROUP[group]));
}

/** Only a place in an HOA has notifications. The guard refuses everyone else before this. */
function ownMembership({ membership }: Caller): CallerMembership {
  if (membership === undefined) {
    throw new ForbiddenError();
  }
  return membership;
}
