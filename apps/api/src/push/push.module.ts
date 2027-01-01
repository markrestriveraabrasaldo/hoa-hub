import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AuthModule } from '../auth/auth.module.js';
import { PushAfterInterceptor } from './push-after.interceptor.js';
import { PushDeliveryService } from './push-delivery.service.js';
import { PushDevicesService } from './push-devices.service.js';
import { PushKeys } from './push-keys.js';
import { PushSender } from './push-sender.js';
import { PushController } from './push.controller.js';
import { WebPushSender } from './web-push-sender.js';

/** The add-phone-notifications module: what is in a person's bell also goes to their phone. */
@Module({
  imports: [AuthModule],
  controllers: [PushController],
  providers: [
    PushKeys,
    PushDevicesService,
    PushDeliveryService,
    { provide: PushSender, useClass: WebPushSender },
    { provide: APP_INTERCEPTOR, useClass: PushAfterInterceptor },
  ],
})
export class PushModule {}
