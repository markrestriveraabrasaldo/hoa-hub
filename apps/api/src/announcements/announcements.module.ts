import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AnnouncementEmailsController } from './announcement-emails.controller.js';
import { AnnouncementMailerService } from './announcement-mailer.service.js';
import { AnnouncementsController } from './announcements.controller.js';
import { AnnouncementsService } from './announcements.service.js';
import { EmailChoiceService } from './email-choice.service.js';
import { StopLinks } from './stop-links.js';
import { SupportAnnouncementsController } from './support-announcements.controller.js';

/** The add-announcements module: what the HOA Admins of a village tell its people. */
@Module({
  imports: [AuthModule],
  controllers: [
    AnnouncementsController,
    AnnouncementEmailsController,
    SupportAnnouncementsController,
  ],
  providers: [AnnouncementsService, AnnouncementMailerService, EmailChoiceService, StopLinks],
})
export class AnnouncementsModule {}
