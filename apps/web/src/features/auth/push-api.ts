import { queryOptions } from '@tanstack/react-query';
import { z } from 'zod';
import { apiDelete, apiPost, apiPut, readJson } from '../../lib/api-client.ts';
import {
  askAndGetAddress,
  type DeviceAddress,
  endAddress,
  getAddress,
  readDevice,
  type ThisDevice,
} from '../../lib/this-device.ts';

const GROUPS = ['visitors', 'payments', 'announcements'] as const;
export type PushGroup = (typeof GROUPS)[number];

const pushState = z.object({
  /** The key of the server. An address is made for one key. */
  key: z.string(),
  isThisOn: z.boolean(),
  /** On how many devices of the person they are on. */
  devices: z.number(),
  /** What the person can get, in the order it is shown. */
  groups: z.array(z.object({ group: z.enum(GROUPS), isOn: z.boolean() })),
});
export interface PhoneNotifications extends z.infer<typeof pushState> {
  readonly device: ThisDevice;
}

/**
 * Whether this device gets notifications, and about what. Nothing for a device
 * that cannot show them. The address goes in the body, never in an address bar
 * or a log.
 */
export const pushQuery = queryOptions({
  queryKey: ['phone-notifications'],
  queryFn: async (): Promise<PhoneNotifications | null> => {
    const device = await readDevice();
    if (device.canShow === 'no') {
      return null;
    }
    const { address } = device;
    const response = await apiPost('push/state', address === null ? {} : { address });
    const state = pushState.parse(await readJson(response));
    return { ...state, device, isThisOn: await isStillOn(state, device) };
  },
});

/**
 * The server got a new key since this device was turned on, so nothing can
 * reach it. It turns itself on again, without a question (Decision 7).
 */
async function isStillOn(
  { key, isThisOn }: z.infer<typeof pushState>,
  device: ThisDevice,
): Promise<boolean> {
  if (!isThisOn || device.key === null || device.key === key) {
    return isThisOn;
  }
  try {
    await saveDevice(await getAddress(key), true);
    return true;
  } catch {
    // Then the switch shows that it is off, and the person can turn it on.
    return false;
  }
}

async function saveDevice(device: DeviceAddress, again: boolean): Promise<void> {
  await apiPut('push/device', { ...device, again });
}

/** Says whether it is on now. It is not when the person did not allow it. */
export async function turnOnHere(key: string): Promise<boolean> {
  const device = await askAndGetAddress(key);
  if (device !== null) {
    await saveDevice(device, false);
  }
  return device !== null;
}

/** The device first, so that nothing shows on it any more when the server cannot be reached. */
export async function turnOffHere(): Promise<void> {
  const address = await endAddress();
  if (address !== null) {
    await apiPost('push/device/off', { address });
  }
}

export async function turnOffEverywhere(): Promise<void> {
  await apiDelete('push/devices');
  await endAddress();
}

export async function switchGroup(input: { group: PushGroup; isOn: boolean }): Promise<void> {
  await apiPut(`push/groups/${input.group}`, { isOn: input.isOn });
}
