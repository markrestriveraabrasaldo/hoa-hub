import { describe, expect, it } from 'vitest';
import { loadAppConfig } from './app-config.js';

const DATABASE_URL = 'postgres://someone:made-up-password@localhost:5432/hoa_hub_test';

describe('loadAppConfig', () => {
  it('reads the port and the database address', () => {
    const config = loadAppConfig({ PORT: '4000', DATABASE_URL });

    expect(config.port).toBe(4000);
    expect(config.databaseUrl).toBe(DATABASE_URL);
  });

  it('uses port 3000 when PORT is not set', () => {
    expect(loadAppConfig({ DATABASE_URL }).port).toBe(3000);
  });

  it.each(['abc', '0', '70000', '3000.5'])('refuses PORT=%s', (port) => {
    expect(() => loadAppConfig({ PORT: port, DATABASE_URL })).toThrow('PORT must be');
  });

  it('refuses to start without a database address', () => {
    expect(() => loadAppConfig({})).toThrow('DATABASE_URL is not set');
  });

  it('refuses a database address that is not PostgreSQL, without repeating it', () => {
    const wrong = 'mysql://someone:made-up-password@localhost/hoa_hub';

    expect(() => loadAppConfig({ DATABASE_URL: wrong })).toThrow('must be a PostgreSQL address');
    expect(() => loadAppConfig({ DATABASE_URL: wrong })).not.toThrow(/made-up-password/);
    expect(() => loadAppConfig({ DATABASE_URL: 'not an address' })).toThrow(
      'must be a PostgreSQL address',
    );
  });
});
