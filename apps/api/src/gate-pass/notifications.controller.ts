import { Controller, Get, Query } from '@nestjs/common';
import { Allow, CurrentCaller } from '../auth/access.js';
import { type PageInput, pageSchema } from '../auth/auth-input.js';
import type { Caller } from '../auth/caller.js';
import { type NewsList, NotificationsService } from './notifications.service.js';

/** What people were told, in the app. A guard is never told anything. */
@Allow('hoa_member', 'hoa_admin', 'estate_admin')
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(
    @CurrentCaller() caller: Caller,
    @Query({ schema: pageSchema }) page: PageInput,
  ): Promise<NewsList> {
    return this.notifications.list(caller, page);
  }
}
