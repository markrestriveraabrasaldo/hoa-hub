const DEFAULT_PORT = 3000;
const MAX_PORT = 65_535;
const POSTGRES_PROTOCOLS = ['postgres:', 'postgresql:'];
const SMTP_PROTOCOLS = ['smtp:', 'smtps:'];
const WEB_PROTOCOLS = ['http:', 'https:'];
const MIN_AUTH_SECRET_LENGTH = 32;
const MAX_TRUSTED_PROXIES = 10;

export interface GoogleCredentials {
  readonly clientId: string;
  readonly clientSecret: string;
}

/** Every setting the backend takes from the environment. Inject this class to read one. */
export class AppConfig {
  readonly port: number;
  readonly databaseUrl: string;
  /** Where email is handed over, such as `smtp://localhost:1025`. May hold a password. */
  readonly smtpUrl: string;
  /** The sender shown on every email, such as `HOA Hub <no-reply@example.test>`. */
  readonly mailFrom: string;
  /** The address people open the app at, such as `http://localhost:5173`. Links in emails start with it. */
  readonly appUrl: string;
  /** Signs session cookies and link tokens. Long, random, and different in every environment. */
  readonly authSecret: string;
  /** The app's own credentials at Google. Missing means Google sign-in is not available. */
  readonly google: GoogleCredentials | undefined;

  /**
   * How many proxies of our own stand in front of the backend. The sign-up
   * limit counts by the visitor's network address, which it reads from what
   * the nearest of them says. Too low, and everyone shares one address. Too
   * high, and a visitor can make one up.
   */
  readonly trustedProxies: number;

  constructor(values: {
    port: number;
    databaseUrl: string;
    smtpUrl: string;
    mailFrom: string;
    appUrl: string;
    authSecret: string;
    google?: GoogleCredentials | undefined;
    trustedProxies?: number;
  }) {
    this.port = values.port;
    this.databaseUrl = values.databaseUrl;
    this.smtpUrl = values.smtpUrl;
    this.mailFrom = values.mailFrom;
    this.appUrl = values.appUrl;
    this.authSecret = values.authSecret;
    this.google = values.google;
    this.trustedProxies = values.trustedProxies ?? 0;
  }
}

/**
 * Reads the settings once, at startup. No other file reads `process.env`
 * (API-11). A missing or malformed value stops the app, and the message never
 * repeats the value, because several of them are secrets.
 */
export function loadAppConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return new AppConfig({
    port: readPort(env['PORT']),
    databaseUrl: readDatabaseUrl(env['DATABASE_URL']),
    smtpUrl: readSmtpUrl(env['SMTP_URL']),
    mailFrom: readMailFrom(env['MAIL_FROM']),
    appUrl: readAppUrl(env['APP_URL']),
    authSecret: readAuthSecret(env['AUTH_SECRET']),
    google: readGoogle(env['GOOGLE_CLIENT_ID'], env['GOOGLE_CLIENT_SECRET']),
    trustedProxies: readTrustedProxies(env['TRUSTED_PROXIES']),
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

function readSmtpUrl(raw: string | undefined): string {
  if (raw === undefined || raw === '') {
    throw new Error('SMTP_URL is not set. Copy apps/api/.env.example to apps/api/.env.');
  }
  if (!URL.canParse(raw) || !SMTP_PROTOCOLS.includes(new URL(raw).protocol)) {
    throw new Error(
      'SMTP_URL must be an email server address that starts with smtp:// or smtps://.',
    );
  }
  return raw;
}

function readMailFrom(raw: string | undefined): string {
  if (raw === undefined || !raw.includes('@')) {
    throw new Error('MAIL_FROM must be set to the address emails are sent from.');
  }
  return raw;
}

function readAppUrl(raw: string | undefined): string {
  if (raw === undefined || !URL.canParse(raw) || !WEB_PROTOCOLS.includes(new URL(raw).protocol)) {
    throw new Error(
      'APP_URL must be the address people open the app at, such as https://example.com.',
    );
  }
  return new URL(raw).origin;
}

function readAuthSecret(raw: string | undefined): string {
  if (raw === undefined || raw.length < MIN_AUTH_SECRET_LENGTH) {
    throw new Error(
      `AUTH_SECRET must be set to at least ${MIN_AUTH_SECRET_LENGTH} random characters.`,
    );
  }
  return raw;
}

function readTrustedProxies(raw: string | undefined): number {
  if (raw === undefined || raw === '') {
    return 0;
  }
  const count = Number(raw);
  if (!Number.isInteger(count) || count < 0 || count > MAX_TRUSTED_PROXIES) {
    throw new Error(`TRUSTED_PROXIES must be a whole number from 0 to ${MAX_TRUSTED_PROXIES}.`);
  }
  return count;
}

/** Google sign-in is optional (add-auth Decision 5), so both values may be left out, but not one. */
function readGoogle(
  clientId: string | undefined = '',
  clientSecret: string | undefined = '',
): GoogleCredentials | undefined {
  if (clientId === '' && clientSecret === '') {
    return undefined;
  }
  if (clientId === '' || clientSecret === '') {
    throw new Error('Set both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, or neither.');
  }
  return { clientId, clientSecret };
}
