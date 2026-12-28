export const UNIQUE_VIOLATION = '23505';
export const FOREIGN_KEY_VIOLATION = '23503';

/** PostgreSQL's code for what went wrong. Drizzle wraps the original error. */
export function postgresCode(error: unknown): unknown {
  const cause = causeOf(error);
  return cause !== undefined && 'code' in cause ? cause.code : undefined;
}

/** The name of the rule in the database that refused a change. */
export function brokenConstraint(error: unknown): unknown {
  const cause = causeOf(error);
  return cause !== undefined && 'constraint' in cause ? cause.constraint : undefined;
}

function causeOf(error: unknown): Error | undefined {
  const cause = error instanceof Error ? error.cause : undefined;
  return cause instanceof Error ? cause : undefined;
}
