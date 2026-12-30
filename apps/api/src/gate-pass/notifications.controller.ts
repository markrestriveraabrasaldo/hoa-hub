import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { Allow, CurrentCaller } from '../auth/access.js';
import { idSchema, type PageInput, pageSchema } from '../auth/auth-input.js';
import type { Caller } from '../auth/caller.js';
import { type NewsList, NotificationsService } from './notifications.service.js';

const seenSchema = z.strictObject({ upToId: idSchema('Say up to which one.') });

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

  /** The number on the bell. */
  @Get('new-count')
  async countNew(@CurrentCaller() caller: Caller): Promise<{ count: number }> {
    return { count: await this.notifications.countNew(caller) };
  }

  @Post('seen')
  @HttpCode(204)
  markSeen(
    @CurrentCaller() caller: Caller,
    @Body({ schema: seenSchema }) { upToId }: { upToId: number },
  ): Promise<void> {
    return this.notifications.markSeen(caller, upToId);
  }
}
