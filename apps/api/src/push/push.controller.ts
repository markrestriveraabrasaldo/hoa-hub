import { Body, Controller, Delete, HttpCode, Param, Post, Put } from '@nestjs/common';
import { z } from 'zod';
import { Allow, CurrentCaller, Needs } from '../auth/access.js';
import type { Caller } from '../auth/caller.js';
import { ADDRESS_MAX_LENGTH } from './push-address.js';
import { PushDevicesService, type PushState } from './push-devices.service.js';
import { PUSH_GROUPS } from './push.schema.js';

const addressSchema = z.string().min(1).max(ADDRESS_MAX_LENGTH);
/** The two keys of a device as the standard gives them: 65 and 16 bytes, in base64 for addresses. */
const deviceSchema = z.strictObject({
  address: addressSchema,
  p256dh: z.string().regex(/^[A-Za-z0-9_-]{87}$/),
  auth: z.string().regex(/^[A-Za-z0-9_-]{22}$/),
  again: z.boolean(),
});
type DeviceBody = z.infer<typeof deviceSchema>;
const stateSchema = z.strictObject({ address: addressSchema.optional() });
const offSchema = z.strictObject({ address: addressSchema });
const groupSchema = z.strictObject({ group: z.enum(PUSH_GROUPS) });
const choiceSchema = z.strictObject({ isOn: z.boolean() });

/**
 * A person's own devices and groups (add-phone-notifications). Every route is
 * about the caller only: none takes the id of a person, and none lists
 * devices. The address of a device is always in the body, because addresses of
 * requests end up in logs.
 */
@Allow('hoa_member', 'hoa_admin', 'security')
@Needs('phone_notifications')
@Controller('push')
export class PushController {
  constructor(private readonly devices: PushDevicesService) {}

  /** What the card and the Account page need. A POST, so the address of the device is not in the path. It changes nothing. */
  @Post('state')
  @HttpCode(200)
  state(
    @CurrentCaller() caller: Caller,
    @Body({ schema: stateSchema }) { address }: z.infer<typeof stateSchema>,
  ): Promise<PushState> {
    return this.devices.state(caller, address);
  }

  /** Turns the device that asks on, for the caller. */
  @Put('device')
  @HttpCode(204)
  async turnOn(
    @CurrentCaller() caller: Caller,
    @Body({ schema: deviceSchema }) device: DeviceBody,
  ): Promise<void> {
    await this.devices.turnOn(caller, device);
  }

  /** The switch of this device, and signing out. */
  @Post('device/off')
  @HttpCode(204)
  async turnOff(
    @CurrentCaller() caller: Caller,
    @Body({ schema: offSchema }) { address }: z.infer<typeof offSchema>,
  ): Promise<void> {
    await this.devices.turnOff(caller, address);
  }

  /** Turn off everywhere. */
  @Delete('devices')
  @HttpCode(204)
  async turnOffEverywhere(@CurrentCaller() caller: Caller): Promise<void> {
    await this.devices.turnOffEverywhere(caller);
  }

  /** One group of news, for all devices of the caller. */
  @Put('groups/:group')
  @HttpCode(204)
  async setGroup(
    @CurrentCaller() caller: Caller,
    @Param({ schema: groupSchema }) { group }: z.infer<typeof groupSchema>,
    @Body({ schema: choiceSchema }) { isOn }: z.infer<typeof choiceSchema>,
  ): Promise<void> {
    await this.devices.setGroup(caller, group, isOn);
  }
}
