import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { AppExceptionFilter } from './app-exception.filter.js';

/** Puts the one error filter in front of every route (API-10). */
@Module({
  providers: [{ provide: APP_FILTER, useClass: AppExceptionFilter }],
})
export class ErrorsModule {}
