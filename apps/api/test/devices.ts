import { createECDH, randomBytes, randomUUID } from 'node:crypto';
import { pushDevices } from '../src/push/push.schema.js';
import type { Answer, TestApp } from './test-app.js';
import type { TestDatabase } from './test-database.js';

/** What a browser gives when notifications are allowed on it. */
export interface TestDevice {
  readonly address: string;
  readonly p256dh: string;
  readonly auth: string;
}

/** A phone or a browser with real keys, at an address of its own. */
export function newDevice(
  address = `https://fcm.googleapis.com/fcm/send/${randomUUID()}`,
): TestDevice {
  const curve = createECDH('prime256v1');
  return {
    address,
    p256dh: curve.generateKeys().toString('base64url'),
    auth: randomBytes(16).toString('base64url'),
  };
}

export function turnOn(
  testApp: TestApp,
  { cookie }: { readonly cookie: string },
  device: TestDevice,
  again = false,
): Promise<Answer> {
  return testApp.send('PUT', 'push/device', { cookie, body: { ...device, again } });
}

/** Whose device is at which address, oldest first. */
export async function savedDevices({
  db,
}: TestDatabase): Promise<readonly { readonly accountId: number; readonly address: string }[]> {
  return db
    .select({ accountId: pushDevices.accountId, address: pushDevices.address })
    .from(pushDevices)
    .orderBy(pushDevices.id);
}
