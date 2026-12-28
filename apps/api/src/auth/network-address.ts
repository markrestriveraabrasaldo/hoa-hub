import { createHmac } from 'node:crypto';
import { isIPv6 } from 'node:net';

/**
 * Stands for one network address without holding it, for counting only. The
 * secret keeps anyone who sees the hash from trying every address until one
 * matches.
 */
export function networkHash(address: string, secret: string): string {
  return createHmac('sha256', secret)
    .update(`network-address:${networkOf(address)}`)
    .digest('hex');
}

/**
 * The part of an address that names one network. For IPv4 that is all of it.
 * For IPv6 it is the first four groups: a home gets all the addresses below
 * them, so counting each one would limit nobody.
 */
export function networkOf(address: string): string {
  // An IPv4 address that arrived over IPv6, such as `::ffff:192.0.2.1`.
  const ipv4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address)?.[1];
  if (ipv4 !== undefined) {
    return ipv4;
  }
  if (!isIPv6(address)) {
    return address;
  }
  const [front = '', back] = (address.split('%')[0] ?? '').toLowerCase().split('::');
  const before = front === '' ? [] : front.split(':');
  const after = back === undefined || back === '' ? [] : back.split(':');
  const gap = Array.from({ length: Math.max(0, 8 - before.length - after.length) }, () => '0');
  return [...before, ...gap, ...after]
    .slice(0, 4)
    .map((group) => group.replace(/^0+(?=.)/, ''))
    .join(':');
}
