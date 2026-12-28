import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { AppLogger } from '../logging/app-logger.js';
import { ForbiddenError, NotFoundError, UnauthenticatedError } from './app-errors.js';

/** What every failed request sends back: one plain sentence and nothing else. */
export interface ErrorResponse {
  readonly message: string;
}

const UNEXPECTED: ErrorResponse = { message: 'Something went wrong. Please try again.' };

/**
 * The one place that turns an error into a response (API-10). The caller gets
 * a status and a plain message. Stack traces, SQL and internal details stay in
 * the log (SEC-14).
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
    if (error instanceof NotFoundError) {
      return { status: 404, body: { message: error.message } };
    }
    if (error instanceof UnauthenticatedError) {
      return { status: 401, body: { message: error.message } };
    }
    if (error instanceof ForbiddenError) {
      return { status: 403, body: { message: error.message } };
    }
    // Errors Nest raises itself, such as an address that has no route.
    if (error instanceof HttpException && error.getStatus() < 500) {
      return { status: error.getStatus(), body: { message: error.message } };
    }
    this.logger.error('request_failed', error);
    return { status: 500, body: UNEXPECTED };
  }
}
