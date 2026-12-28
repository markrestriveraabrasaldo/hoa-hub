import { Module } from '@nestjs/common';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { AppExceptionFilter } from './app-exception.filter.js';
import { InputValidationPipe } from './input-validation.pipe.js';

/**
 * The two things every route shares at its edge: input is checked against the
 * route's schema on the way in (API-5), and every failure leaves in one shape
 * (API-10).
 */
@Module({
  providers: [
    { provide: APP_PIPE, useClass: InputValidationPipe },
    { provide: APP_FILTER, useClass: AppExceptionFilter },
  ],
})
export class ErrorsModule {}
