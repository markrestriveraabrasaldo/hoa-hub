/** `MC` for `Maria Dela Cruz`: the first and the last name. */
export function initialsOf(name: string): string {
  const names = name.split(/\s+/).filter((part) => part !== '');
  const [first, last] = [names[0], names.length > 1 ? names.at(-1) : undefined];
  return [first, last]
    .map((part) => (part === undefined ? '' : String.fromCodePoint(part.codePointAt(0) ?? 32)))
    .join('')
    .toUpperCase();
}
