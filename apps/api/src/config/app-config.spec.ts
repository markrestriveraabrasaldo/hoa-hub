import { describe, expect, it } from 'vitest';
import { loadAppConfig } from './app-config.js';

const DATABASE_URL = 'postgres://someone:made-up-password@localhost:5432/hoa_hub_test';
const SMTP_URL = 'smtp://someone:made-up-password@localhost:1025';
const MAIL_FROM = 'HOA Hub <no-reply@hoa-hub.test>';
const APP_URL = 'http://localhost:5173';
const AUTH_SECRET = 'made-up-secret-that-is-long-enough-000';
const STORAGE = {
  STORAGE_ENDPOINT: 'http://localhost:8333',
  STORAGE_REGION: 'us-east-1',
  STORAGE_BUCKET: 'hoa-hub-test',
  STORAGE_ACCESS_KEY_ID: 'made-up-key-id',
  STORAGE_SECRET_ACCESS_KEY: 'made-up-key',
};
const VALID = { DATABASE_URL, SMTP_URL, MAIL_FROM, APP_URL, AUTH_SECRET, ...STORAGE };

describe('loadAppConfig', () => {
  it('reads the port and the database address', () => {
    const config = loadAppConfig({ ...VALID, PORT: '4000' });

    expect(config.port).toBe(4000);
    expect(config.databaseUrl).toBe(DATABASE_URL);
    expect(config.smtpUrl).toBe(SMTP_URL);
    expect(config.mailFrom).toBe(MAIL_FROM);
  });

  it('uses port 3000 when PORT is not set', () => {
    expect(loadAppConfig(VALID).port).toBe(3000);
  });

  it.each(['abc', '0', '70000', '3000.5'])('refuses PORT=%s', (port) => {
    expect(() => loadAppConfig({ ...VALID, PORT: port })).toThrow('PORT must be');
  });

  it('refuses to start without a database address', () => {
    expect(() => loadAppConfig({ ...VALID, DATABASE_URL: undefined })).toThrow(
      'DATABASE_URL is not set',
    );
  });

  it('refuses a database address that is not PostgreSQL, without repeating it', () => {
    const wrong = 'mysql://someone:made-up-password@localhost/hoa_hub';

    expect(() => loadAppConfig({ ...VALID, DATABASE_URL: wrong })).toThrow(
      'must be a PostgreSQL address',
    );
    expect(() => loadAppConfig({ ...VALID, DATABASE_URL: wrong })).not.toThrow(/made-up-password/);
    expect(() => loadAppConfig({ ...VALID, DATABASE_URL: 'not an address' })).toThrow(
      'must be a PostgreSQL address',
    );
  });

  it('refuses to start without an email server address, or with a wrong one', () => {
    const wrong = 'http://someone:made-up-password@localhost:1025';

    expect(() => loadAppConfig({ ...VALID, SMTP_URL: undefined })).toThrow('SMTP_URL is not set');
    expect(() => loadAppConfig({ ...VALID, SMTP_URL: wrong })).toThrow('must be an email server');
    expect(() => loadAppConfig({ ...VALID, SMTP_URL: wrong })).not.toThrow(/made-up-password/);
  });

  it('reads where files are kept', () => {
    expect(loadAppConfig(VALID).storage).toEqual({
      endpoint: 'http://localhost:8333',
      region: 'us-east-1',
      bucket: 'hoa-hub-test',
      accessKeyId: 'made-up-key-id',
      secretAccessKey: 'made-up-key',
    });
  });

  it.each(Object.keys(STORAGE))('refuses to start without %s', (name) => {
    expect(() => loadAppConfig({ ...VALID, [name]: undefined })).toThrow(`${name} is not set`);
    expect(() => loadAppConfig({ ...VALID, [name]: '' })).toThrow(`${name} is not set`);
  });

  it('refuses a storage address that is not a web address', () => {
    expect(() => loadAppConfig({ ...VALID, STORAGE_ENDPOINT: 'localhost:8333' })).toThrow(
      'STORAGE_ENDPOINT must be',
    );
  });

  it('refuses to start without a sender address', () => {
    expect(() => loadAppConfig({ ...VALID, MAIL_FROM: undefined })).toThrow(
      'MAIL_FROM must be set',
    );
    expect(() => loadAppConfig({ ...VALID, MAIL_FROM: 'HOA Hub' })).toThrow(
      'MAIL_FROM must be set',
    );
  });

  it('keeps only the origin of the app address', () => {
    expect(loadAppConfig({ ...VALID, APP_URL: 'https://hoa-hub.test/some/page' }).appUrl).toBe(
      'https://hoa-hub.test',
    );
    expect(() => loadAppConfig({ ...VALID, APP_URL: 'hoa-hub.test' })).toThrow('APP_URL must be');
    expect(() => loadAppConfig({ ...VALID, APP_URL: undefined })).toThrow('APP_URL must be');
  });

  it('refuses a missing or short sign-in secret, without repeating it', () => {
    expect(() => loadAppConfig({ ...VALID, AUTH_SECRET: undefined })).toThrow(
      'AUTH_SECRET must be',
    );
    expect(() => loadAppConfig({ ...VALID, AUTH_SECRET: 'too-short' })).toThrow(
      'AUTH_SECRET must be',
    );
    expect(() => loadAppConfig({ ...VALID, AUTH_SECRET: 'too-short' })).not.toThrow(/too-short/);
  });

  it('has no Google credentials when neither is set, or when both are empty', () => {
    expect(loadAppConfig(VALID).google).toBeUndefined();
    expect(
      loadAppConfig({ ...VALID, GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '' }).google,
    ).toBeUndefined();
  });

  it('reads both Google credentials, and refuses one without the other', () => {
    const id = { GOOGLE_CLIENT_ID: 'made-up-id' };
    const secret = { GOOGLE_CLIENT_SECRET: 'made-up-secret' };

    expect(loadAppConfig({ ...VALID, ...id, ...secret }).google).toEqual({
      clientId: 'made-up-id',
      clientSecret: 'made-up-secret',
    });
    expect(() => loadAppConfig({ ...VALID, ...id })).toThrow('or neither');
    expect(() => loadAppConfig({ ...VALID, ...secret })).toThrow('or neither');
  });

  it('takes no proxy at its word unless told how many there are', () => {
    expect(loadAppConfig(VALID).trustedProxies).toBe(0);
    expect(loadAppConfig({ ...VALID, TRUSTED_PROXIES: '1' }).trustedProxies).toBe(1);
  });

  it.each(['-1', '1.5', 'true', '11'])('refuses %s as a number of proxies', (value) => {
    expect(() => loadAppConfig({ ...VALID, TRUSTED_PROXIES: value })).toThrow(/TRUSTED_PROXIES/);
  });

  it('serves no PWA unless told where it is', () => {
    expect(loadAppConfig(VALID).webAppFolder).toBeUndefined();
    expect(loadAppConfig({ ...VALID, WEB_APP_FOLDER: '' }).webAppFolder).toBeUndefined();
    expect(loadAppConfig({ ...VALID, WEB_APP_FOLDER: '../web/dist' }).webAppFolder).toBe(
      '../web/dist',
    );
  });

  it('reads who the first Product Owner is, with the email in lower case', () => {
    const name = { FIRST_PRODUCT_OWNER_NAME: ' Ana Reyes ' };
    const email = { FIRST_PRODUCT_OWNER_EMAIL: ' Ana.Reyes@hoa-hub.test ' };

    expect(loadAppConfig(VALID).firstProductOwner).toBeUndefined();
    expect(loadAppConfig({ ...VALID, ...name, ...email }).firstProductOwner).toEqual({
      name: 'Ana Reyes',
      email: 'ana.reyes@hoa-hub.test',
    });
    expect(() => loadAppConfig({ ...VALID, ...name })).toThrow('or neither');
    expect(() => loadAppConfig({ ...VALID, ...email })).toThrow('or neither');
  });

  it('refuses a first Product Owner whose email or name cannot be stored, without repeating it', () => {
    const name = { FIRST_PRODUCT_OWNER_NAME: 'Ana Reyes' };
    const wrong = { ...VALID, ...name, FIRST_PRODUCT_OWNER_EMAIL: 'ana.reyes' };
    const long = {
      ...VALID,
      FIRST_PRODUCT_OWNER_NAME: 'a'.repeat(101),
      FIRST_PRODUCT_OWNER_EMAIL: 'ana.reyes@hoa-hub.test',
    };

    expect(() => loadAppConfig(wrong)).toThrow('must be an email address');
    expect(() => loadAppConfig(wrong)).not.toThrow(/ana\.reyes/);
    expect(() => loadAppConfig(long)).toThrow('at most 100');
  });
});
