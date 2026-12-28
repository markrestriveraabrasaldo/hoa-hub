import { describe, expect, it } from 'vitest';
import { networkHash, networkOf } from './network-address.js';

describe('the network an address belongs to', () => {
  // Addresses set aside for examples.
  it.each([
    ['192.0.2.7', '192.0.2.7'],
    ['::ffff:192.0.2.7', '192.0.2.7'],
    ['2001:db8:1:2:aaaa:bbbb:cccc:dddd', '2001:db8:1:2'],
    ['2001:DB8:1:2::5', '2001:db8:1:2'],
    ['2001:0db8::1', '2001:db8:0:0'],
    ['::1', '0:0:0:0'],
  ])('of %s is %s', (address, network) => {
    expect(networkOf(address)).toBe(network);
  });

  it('is stored as a hash that needs the secret to be made', () => {
    const hash = networkHash('192.0.2.7', 'one secret');

    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(networkHash('192.0.2.7', 'one secret')).toBe(hash);
    expect(networkHash('192.0.2.7', 'another secret')).not.toBe(hash);
  });
});
