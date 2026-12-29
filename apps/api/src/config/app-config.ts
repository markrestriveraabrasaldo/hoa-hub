const DEFAULT_PORT = 3000;
const MAX_PORT = 65_535;
const POSTGRES_PROTOCOLS = ['postgres:', 'postgresql:'];
const SMTP_PROTOCOLS = ['smtp:', 'smtps:'];
const WEB_PROTOCOLS = ['http:', 'https:'];
const MIN_AUTH_SECRET_LENGTH = 32;
const MAX_TRUSTED_PROXIES = 10;
const MAX_NAME_LENGTH = 100;

export interface GoogleCredentials {
  readonly clientId: string;
  readonly clientSecret: string;
}

/** Who gets the first Product Owner account. */
export interface FirstProductOwner {
  readonly name: string;
  readonly email: string;
}

/** A private bucket at a provider that speaks the S3 standard. */
export interface StorageSettings {
  /** The provider's address, such as `http://localhost:8333`. Links to files start with it. */
  readonly endpoint: string;
  readonly region: string;
  readonly bucket: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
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
  /** Where private files are kept, such as receipt photos. */
  readonly storage: StorageSettings;
  /** The app's own credentials at Google. Missing means Google sign-in is not available. */
  readonly google: GoogleCredentials | undefined;

  /**
   * How many proxies of our own stand in front of the backend. The sign-up
   * limit counts by the visitor's network address, which it reads from what
   * the nearest of them says. Too low, and everyone shares one address. Too
   * high, and a visitor can make one up.
   */
  readonly trustedProxies: number;
  /** The folder of the built PWA, when the backend serves it too. Missing in development. */
  readonly webAppFolder: string | undefined;
  /** Read by the setup step only (`src/setup/`). Missing means nobody is added. */
  readonly firstProductOwner: FirstProductOwner | undefined;

  constructor(values: {
    port: number;
    databaseUrl: string;
    smtpUrl: string;
    mailFrom: string;
    appUrl: string;
    authSecret: string;
    storage: StorageSettings;
    google?: GoogleCredentials | undefined;
    trustedProxies?: number;
    webAppFolder?: string | undefined;
    firstProductOwner?: FirstProductOwner | undefined;
  }) {
    this.port = values.port;
    this.databaseUrl = values.databaseUrl;
    this.smtpUrl = values.smtpUrl;
    this.mailFrom = values.mailFrom;
    this.appUrl = values.appUrl;
    this.authSecret = values.authSecret;
    this.storage = values.storage;
    this.google = values.google;
    this.trustedProxies = values.trustedProxies ?? 0;
    this.webAppFolder = values.webAppFolder;
    this.firstProductOwner = values.firstProductOwner;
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
    storage: readStorage(env),
    google: readGoogle(env['GOOGLE_CLIENT_ID'], env['GOOGLE_CLIENT_SECRET']),
    trustedProxies: readTrustedProxies(env['TRUSTED_PROXIES']),
    // An empty value is the same as none.
    webAppFolder: env['WEB_APP_FOLDER'] || undefined,
    firstProductOwner: readFirstProductOwner(
      env['FIRST_PRODUCT_OWNER_NAME'],
      env['FIRST_PRODUCT_OWNER_EMAIL'],
    ),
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

function readStorage(env: NodeJS.ProcessEnv): StorageSettings {
  const read = (name: string): string => {
    const value = env[name];
    if (value === undefined || value === '') {
      throw new Error(`${name} is not set. Copy it from apps/api/.env.example to apps/api/.env.`);
    }
    return value;
  };
  const endpoint = read('STORAGE_ENDPOINT');
  if (!URL.canParse(endpoint) || !WEB_PROTOCOLS.includes(new URL(endpoint).protocol)) {
    throw new Error('STORAGE_ENDPOINT must be an address that starts with https:// or http://.');
  }
  return {
    endpoint,
    region: read('STORAGE_REGION'),
    bucket: read('STORAGE_BUCKET'),
    accessKeyId: read('STORAGE_ACCESS_KEY_ID'),
    secretAccessKey: read('STORAGE_SECRET_ACCESS_KEY'),
  };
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

function readFirstProductOwner(rawName = '', rawEmail = ''): FirstProductOwner | undefined {
  const name = rawName.trim();
  // Accounts keep their email in lower case.
  const email = rawEmail.trim().toLowerCase();
  if (name === '' && email === '') {
    return undefined;
  }
  if (name === '' || email === '') {
    throw new Error('Set both FIRST_PRODUCT_OWNER_NAME and FIRST_PRODUCT_OWNER_EMAIL, or neither.');
  }
  if (name.length > MAX_NAME_LENGTH) {
    throw new Error(`FIRST_PRODUCT_OWNER_NAME must be at most ${MAX_NAME_LENGTH} characters.`);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('FIRST_PRODUCT_OWNER_EMAIL must be an email address.');
  }
  return { name, email };
}
