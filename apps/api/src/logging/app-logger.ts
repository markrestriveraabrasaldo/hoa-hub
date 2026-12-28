import { Injectable, Logger } from '@nestjs/common';
import { maskFieldsForLog } from './mask.js';

/** Extra facts for a log line, such as `{ accountId: 12, hoaId: 3 }`. */
export type LogFields = Readonly<Record<string, unknown>>;

/**
 * The only way the backend writes a log line (API-12). Every line is an event
 * name plus fields, written as one line of JSON, and every field goes through
 * `maskFieldsForLog`, so a feature cannot leak a password, a token or an email
 * address by forgetting to hide it.
 *
 * Log ids, not people: `logger.event('sign_in_failed', { accountId })`.
 */
@Injectable()
export class AppLogger {
  private readonly logger = new Logger('App');

  /** Something that happened in normal use. */
  event(name: string, fields: LogFields = {}): void {
    this.logger.log(toLine(name, fields));
  }

  /** Something unusual that the app handled. */
  warn(name: string, fields: LogFields = {}): void {
    this.logger.warn(toLine(name, fields));
  }

  /** Something that failed. The error's message is masked like any other field. */
  error(name: string, error: unknown, fields: LogFields = {}): void {
    this.logger.error(toLine(name, { ...fields, error }));
  }
}

function toLine(name: string, fields: LogFields): string {
  return JSON.stringify({ event: name, ...maskFieldsForLog(fields) });
}
