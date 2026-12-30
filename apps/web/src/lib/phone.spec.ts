import { describe, expect, it } from 'vitest';
import { phoneText } from './phone.ts';

describe('phoneText', () => {
  it.each([
    ['09175550100', '0917 555 0100'],
    ['+639175550100', '+63 917 555 0100'],
    ['0285550100', '0285550100'],
    ['+14155550100', '+14155550100'],
  ])('writes %s as %s', (phone, text) => {
    expect(phoneText(phone)).toBe(text);
  });
});
