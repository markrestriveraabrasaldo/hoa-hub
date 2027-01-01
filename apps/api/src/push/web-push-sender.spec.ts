import { createDecipheriv, createECDH, hkdfSync, randomBytes } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadAppConfig } from '../config/app-config.js';
import { PushKeys } from './push-keys.js';
import type { PushMessage } from './push-sender.js';
import { WebPushSender } from './web-push-sender.js';

const MESSAGE: PushMessage = {
  title: 'Greenfield Village',
  body: 'Your visitor checked in at North Gate.',
  path: '/passes/12',
  tag: 'pass-12',
  keepSeconds: 3600,
  isUrgent: true,
};
const ADDRESS = 'https://fcm.googleapis.com/fcm/send/abc';
const config = loadAppConfig();

/** A device that can read what is sent to it, as a browser does (RFC 8291 and RFC 8188). */
function device(address = ADDRESS) {
  const curve = createECDH('prime256v1');
  const own = curve.generateKeys();
  const auth = randomBytes(16);
  return {
    target: { address, p256dh: own.toString('base64url'), auth: auth.toString('base64url') },
    read(body: Buffer): unknown {
      const salt = body.subarray(0, 16);
      const theirs = body.subarray(21, 21 + (body[20] ?? 0));
      const sealed = body.subarray(21 + theirs.length);
      const secret = Buffer.from(
        hkdfSync(
          'sha256',
          curve.computeSecret(theirs),
          auth,
          Buffer.concat([Buffer.from('WebPush: info\0'), own, theirs]),
          32,
        ),
      );
      const derive = (info: string, length: number) =>
        Buffer.from(hkdfSync('sha256', secret, salt, `Content-Encoding: ${info}\0`, length));
      const open = createDecipheriv('aes-128-gcm', derive('aes128gcm', 16), derive('nonce', 12));
      open.setAuthTag(sealed.subarray(-16));
      const text = Buffer.concat([open.update(sealed.subarray(0, -16)), open.final()]).toString();
      // The end of the text is marked with a 2, and may be filled up with zeros.
      return JSON.parse(text.slice(0, text.lastIndexOf('\u0002'))) as unknown;
    },
  };
}

/** How the server talks to a carrying service: tasks 1.3 and 1.5 of add-phone-notifications. */
describe('calling a carrying service', () => {
  const sender = new WebPushSender(new PushKeys(config));
  const calls: { readonly address: string; readonly init: RequestInit }[] = [];
  let answer: () => Promise<Response>;

  beforeEach(() => {
    calls.length = 0;
    answer = () => Promise.resolve(new Response(null, { status: 201 }));
    vi.stubGlobal('fetch', (address: URL, init: RequestInit) => {
      calls.push({ address: address.href, init });
      return answer();
    });
  });

  it('sends a message that only the device can read, signed, and with how long it lives', async () => {
    const phone = device();
    expect(await sender.send(phone.target, MESSAGE)).toEqual({ outcome: 'taken', status: 201 });
    const [call] = calls;
    expect(call?.address).toBe(ADDRESS);
    expect(call?.init).toMatchObject({ method: 'POST', redirect: 'manual' });
    const headers = new Headers(call?.init.headers);
    expect(headers.get('ttl')).toBe('3600');
    expect(headers.get('urgency')).toBe('high');
    expect(headers.get('authorization')).toMatch(/^vapid t=/);

    const sent = Buffer.from(await new Response(call?.init.body).arrayBuffer());
    expect(sent.toString('latin1')).not.toContain('North Gate');
    expect(phone.read(sent)).toEqual({
      title: 'Greenfield Village',
      body: 'Your visitor checked in at North Gate.',
      path: '/passes/12',
      tag: 'pass-12',
    });
  });

  it.each([
    [200, 'taken'],
    [404, 'gone'],
    [410, 'gone'],
    [429, 'later'],
    [500, 'later'],
    [503, 'later'],
    [400, 'refused'],
    [401, 'refused'],
    [403, 'refused'],
    [413, 'refused'],
  ])('takes the answer %s as %s', async (status, outcome) => {
    answer = () => Promise.resolve(new Response('Something', { status }));
    expect(await sender.send(device().target, MESSAGE)).toEqual({ outcome, status });
  });

  it('Carrying service redirects: the other address is never called', async () => {
    answer = () =>
      Promise.resolve(
        new Response(null, { status: 307, headers: { location: 'https://169.254.169.254/' } }),
      );
    expect(await sender.send(device().target, MESSAGE)).toEqual({
      outcome: 'refused',
      status: 307,
    });
    expect(calls.map(({ address }) => address)).toEqual([ADDRESS]);
  });

  it('is tried later when it cannot be reached', async () => {
    answer = () => Promise.reject(new TypeError('fetch failed'));
    expect(await sender.send(device().target, MESSAGE)).toEqual({ outcome: 'later', status: null });
  });

  it('calls nothing for a saved address that is not a known carrying service', async () => {
    for (const address of ['https://example.com/a', 'https://push.apple.com.example.net/a']) {
      const given = await sender.send(device(address).target, MESSAGE);
      expect(given).toEqual({ outcome: 'refused', status: 0 });
    }
    expect(calls).toEqual([]);
  });

  it('gives up on keys that no message can be made for', async () => {
    const { target } = device();
    const broken = await sender.send({ ...target, p256dh: 'A'.repeat(87) }, MESSAGE);
    expect(broken).toEqual({ outcome: 'refused', status: 0 });
    expect(calls).toEqual([]);
  });

  it('has the same key each time, another with another server secret, and never the secret itself', () => {
    const { authSecret } = config;
    const one = new PushKeys(config);
    expect(new PushKeys(config).publicKey).toBe(one.publicKey);
    vi.stubEnv('AUTH_SECRET', `${authSecret} changed`);
    const other = new PushKeys(loadAppConfig());
    vi.unstubAllEnvs();
    expect(other.publicKey).not.toBe(one.publicKey);
    expect(Buffer.from(one.publicKey, 'base64url')).toHaveLength(65);
    expect(JSON.stringify(one)).not.toContain(authSecret);
    expect(one.subject).toMatch(/^mailto:[^<>\s]+@[^<>\s]+$/);
  });
});
