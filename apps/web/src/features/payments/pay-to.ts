export interface PayLine {
  /** What is beside the number, or the whole line when it has none. */
  readonly text: string;
  /** An account or mobile number as the HOA wrote it. */
  readonly number?: string;
}

/** At least 7 digits, with spaces or dashes between them at most. */
const NUMBER = /\+?\d(?:[ -]?\d){6,}/g;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const trim = (text: string): string => text.replaceAll(/^[\s:,;.–-]+|[\s:,;–-]+$/g, '');

/**
 * An HOA writes where to pay in its own words. This finds the numbers that
 * someone has to type in another app, so that each can be copied.
 */
export function payLines(details: string): PayLine[] {
  return details.split('\n').flatMap((line): PayLine[] => {
    const numbers = [...line.matchAll(NUMBER)].filter(([number]) => !DATE.test(number));
    const [first] = numbers;
    if (first === undefined) {
      return line.trim() === '' ? [] : [{ text: line.trim() }];
    }
    if (numbers.length === 1) {
      const [number] = first;
      const before = trim(line.slice(0, first.index));
      const after = trim(line.slice(first.index + number.length));
      return [{ text: [before, after].filter((part) => part !== '').join(', '), number }];
    }
    // With more than one, nobody can say which words belong to which, so the line stays whole.
    return [{ text: line.trim() }, ...numbers.map(([number]) => ({ text: '', number }))];
  });
}

/** Without spaces and dashes, which GCash and banks do not take. */
export function toCopy(number: string): string {
  return number.replaceAll(/[ -]/g, '');
}
