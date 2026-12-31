import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SiteController } from './site.controller.js';
import { SiteService } from './site.service.js';

/** The public pages and the screen where a Product Owner changes them (add-public-pages). */
@Module({
  imports: [AuthModule],
  controllers: [SiteController],
  providers: [SiteService],
})
export class SiteModule {}
