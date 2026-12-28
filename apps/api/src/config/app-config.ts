const DEFAULT_PORT = 3000;
const MAX_PORT = 65_535;
const POSTGRES_PROTOCOLS = ['postgres:', 'postgresql:'];

/** Every setting the backend takes from the environment. Inject this class to read one. */
export class AppConfig {
  readonly port: number;
  readonly databaseUrl: string;

  constructor(values: { port: number; databaseUrl: string }) {
    this.port = values.port;
    this.databaseUrl = values.databaseUrl;
  }
}

/**
 * Reads the settings once, at startup. No other file reads `process.env`
 * (API-11). A missing or malformed value stops the app, and the message never
 * repeats the value, because a database address holds a password.
 */
export function loadAppConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return new AppConfig({
    port: readPort(env['PORT']),
    databaseUrl: readDatabaseUrl(env['DATABASE_URL']),
  });
}

function readPort(raw: string | undefined): number {
  if (raw === undefined || raw === '') {
    return DEFAULT_PORT;
  }
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > MAX_PORT) {
    throw new Error(`PORT must be a whole number from 1 to ${MAX_PORT}.`);
  }
  return port;
}

function readDatabaseUrl(raw: string | undefined): string {
  if (raw === undefined || raw === '') {
    throw new Error('DATABASE_URL is not set. Copy apps/api/.env.example to apps/api/.env.');
  }
  if (!URL.canParse(raw) || !POSTGRES_PROTOCOLS.includes(new URL(raw).protocol)) {
    throw new Error('DATABASE_URL must be a PostgreSQL address that starts with postgres://.');
  }
  return raw;
}
