import { Global, Module } from '@nestjs/common';
import { AppConfig, loadAppConfig } from './app-config.js';

/** Makes `AppConfig` injectable everywhere. The environment is read once, here. */
@Global()
@Module({
  providers: [{ provide: AppConfig, useFactory: () => loadAppConfig() }],
  exports: [AppConfig],
})
export class ConfigModule {}
