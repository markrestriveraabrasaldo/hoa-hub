import { Module } from '@nestjs/common';
import { AnnouncementsModule } from './announcements/announcements.module.js';
import { AuthModule } from './auth/auth.module.js';
import { ConfigModule } from './config/config.module.js';
import { DatabaseModule } from './database/database.module.js';
import { EmailModule } from './email/email.module.js';
import { ErrorsModule } from './errors/errors.module.js';
import { FeaturesModule } from './features/features.module.js';
import { FilesModule } from './files/files.module.js';
import { GatePassModule } from './gate-pass/gate-pass.module.js';
import { HealthModule } from './health/health.module.js';
import { JobsModule } from './jobs/jobs.module.js';
import { LoggingModule } from './logging/logging.module.js';
import { MapModule } from './map/map.module.js';
import { PaymentsModule } from './payments/payments.module.js';
import { PushModule } from './push/push.module.js';
import { SiteModule } from './site/site.module.js';

/** The root module. Each change in `openspec/changes/` adds one module here (API-1). */
@Module({
  imports: [
    ConfigModule,
    LoggingModule,
    DatabaseModule,
    ErrorsModule,
    EmailModule,
    FilesModule,
    JobsModule,
    HealthModule,
    AuthModule,
    PaymentsModule,
    MapModule,
    GatePassModule,
    SiteModule,
    AnnouncementsModule,
    PushModule,
    FeaturesModule,
  ],
})
export class AppModule {}
