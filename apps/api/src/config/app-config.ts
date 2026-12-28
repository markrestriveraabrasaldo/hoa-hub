const DEFAULT_PORT = 3000;
const MAX_PORT = 65_535;

export interface AppConfig {
  readonly port: number;
}

/**
 * Reads every setting the backend takes from the environment, once, at startup.
 * No other file reads `process.env` (API-11). A malformed value stops the app.
 */
export function loadAppConfig(): AppConfig {
  return { port: readPort(process.env['PORT']) };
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
