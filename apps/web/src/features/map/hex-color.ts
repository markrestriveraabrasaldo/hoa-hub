type HexColor = `#${string}`;

/**
 * A color as the drawing tools need it, such as `#173B2D`. The production build
 * shortens colors where it can, so `#FFFFFF` in the tokens arrives as `#fff`.
 */
export function toHex(color: string): HexColor {
  const digits = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(color)?.[1];
  if (digits === undefined) {
    throw new TypeError(`The drawing tools need a color like #173B2D, not "${color}".`);
  }
  return `#${digits.length === 3 ? digits.replaceAll(/./g, '$&$&') : digits}`;
}
