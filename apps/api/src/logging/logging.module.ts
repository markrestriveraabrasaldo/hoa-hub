import { Global, Module } from '@nestjs/common';
import { AppLogger } from './app-logger.js';

/** Makes `AppLogger` injectable everywhere. */
@Global()
@Module({
  providers: [AppLogger],
  exports: [AppLogger],
})
export class LoggingModule {}
