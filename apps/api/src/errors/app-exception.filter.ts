import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { AppLogger } from '../logging/app-logger.js';
import { AppError, type FieldProblem, InvalidInputError } from './app-errors.js';

/** What every failed request sends back, and nothing else. */
export interface ErrorResponse {
  /** A short fixed word the PWA can switch on, such as `not_found`. */
  readonly code: string;
  /** One plain sentence for the person. */
  readonly message: string;
  /** Only for `invalid_input`: what is wrong with each field. */
  readonly fields?: readonly FieldProblem[];
}

const UNEXPECTED: ErrorResponse = {
  code: 'unexpected',
  message: 'Something went wrong. Please try again.',
};

/**
 * The one place that turns an error into a response (API-10). The caller gets
 * a status, a code and a plain message. Stack traces, SQL and internal
 * details stay in the log (SEC-14).
 */
@Catch()
export class AppExceptionFilter implements ExceptionFilter {
  constructor(
    private readonly adapterHost: HttpAdapterHost,
    private readonly logger: AppLogger,
  ) {}

  catch(error: unknown, host: ArgumentsHost): void {
    const { status, body } = this.shape(error);
    const response: unknown = host.switchToHttp().getResponse();
    this.adapterHost.httpAdapter.reply(response, body, status);
  }

  private shape(error: unknown): { status: number; body: ErrorResponse } {
    if (error instanceof InvalidInputError) {
      const { code, message, fields } = error;
      return { status: error.status, body: { code, message, fields } };
    }
    if (error instanceof AppError) {
      return { status: error.status, body: { code: error.code, message: error.message } };
    }
    // Errors Nest raises itself, such as an address that has no route.
    if (error instanceof HttpException && error.getStatus() < 500) {
      const status = error.getStatus();
      return {
        status,
        body: { code: status === 404 ? 'not_found' : 'bad_request', message: error.message },
      };
    }
    this.logger.error('request_failed', error);
    return { status: 500, body: UNEXPECTED };
  }
}
