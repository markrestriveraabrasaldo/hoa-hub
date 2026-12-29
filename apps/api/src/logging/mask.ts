import { DrizzleQueryError } from 'drizzle-orm';
import { brokenConstraint, postgresCode } from '../database/postgres-error.js';

/** What a hidden value is replaced with, so a reader can tell what kind it was. */
const HIDDEN = '[hidden]';
const HIDDEN_EMAIL = '[email]';
const HIDDEN_TOKEN = '[token]';
const HIDDEN_HASH = '[hash]';

/**
 * Field names whose value is never logged, whatever it holds. Matched as part
 * of the name and without regard to case, so `newPassword`, `sessionToken`
 * and `Set-Cookie` are all covered. `passId` is the number of a gate pass, and no secret.
 * The last ones are a visitor's name and plate number, and the codes of their pass.
 */
const SECRET_FIELD =
  /pass(?!Id$)|token|secret|authorization|cookie|credential|otp|hash|signature|api[-_]?key|visitor[-_]?name|plate[-_]?number|backup[-_]?code|seed/i;

const EMAIL = /[^\s@<>"',;:()]+@[^\s@<>"',;:()]+\.[^\s@<>"',;:()]+/g;
const PASSWORD_HASH = /\$(?:argon2(?:id|i|d)|2[aby]|scrypt)\$[^\s"']+/g;
/** A long run of letters, digits, `-`, `_` or `.`: session tokens, link tokens, signed values. */
const LONG_RANDOM = /[A-Za-z0-9_.-]{24,}/g;
/** Looks random: has at least one digit and one letter, so ordinary long words stay readable. */
const HAS_DIGIT_AND_LETTER = /(?=.*\d)(?=.*[A-Za-z])/;

const MAX_DEPTH = 6;

/**
 * Makes a value safe to write to a log (design Decision 11): no password, no
 * token, and no email address. Ids, HOA ids and event names pass through.
 *
 * It hides the value of any field with a secret-sounding name, and hides
 * email addresses, password hashes and token-like strings wherever they
 * appear, including inside longer text such as a link.
 */
export function maskForLog(value: unknown): unknown {
  return mask(value, 0);
}

/** `maskForLog` for the fields of one log line. */
export function maskFieldsForLog(
  fields: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  return maskFields(fields, 0);
}

function mask(value: unknown, depth: number): unknown {
  if (typeof value === 'string') {
    return maskText(value);
  }
  if (value === null || typeof value !== 'object') {
    return typeof value === 'bigint' ? value.toString() : value;
  }
  if (depth >= MAX_DEPTH) {
    return HIDDEN;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (value instanceof DrizzleQueryError) {
    return failedQuery(value);
  }
  if (value instanceof Error) {
    return { name: value.name, message: maskText(value.message) };
  }
  if (Array.isArray(value)) {
    return value.map((item) => mask(item, depth + 1));
  }
  return maskFields(value, depth);
}

/**
 * A query that failed, without its values: those can be a name, an address or
 * an amount. The message of the error has them, and that of its cause can too.
 */
function failedQuery(error: DrizzleQueryError): Record<string, unknown> {
  return {
    name: error.name,
    message: `Failed query: ${maskText(error.query)}`,
    code: postgresCode(error),
    constraint: brokenConstraint(error),
  };
}

function maskFields(fields: object, depth: number): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(fields).map(([key, item]) => [
      key,
      SECRET_FIELD.test(key) ? HIDDEN : mask(item, depth + 1),
    ]),
  );
}

function maskText(text: string): string {
  return text
    .replaceAll(PASSWORD_HASH, HIDDEN_HASH)
    .replaceAll(EMAIL, HIDDEN_EMAIL)
    .replaceAll(LONG_RANDOM, (run) => (HAS_DIGIT_AND_LETTER.test(run) ? HIDDEN_TOKEN : run));
}
