import { Controller, Get, Param, Query } from '@nestjs/common';
import { z } from 'zod';
import { Allow, CurrentCaller } from '../auth/access.js';
import { type IdParam, idParamSchema } from '../auth/auth-input.js';
import type { Caller } from '../auth/caller.js';
import { AnnouncementsService, type PostList } from './announcements.service.js';

const pageSchema = z.strictObject({ page: z.coerce.number().int().min(1).max(100_000).default(1) });

/**
 * How a Product Owner reads the announcements of an HOA, in the support view.
 * There is no route here that changes one, and each look is recorded.
 */
@Allow('product_owner')
@Controller('hoas/:id/announcements')
export class SupportAnnouncementsController {
  constructor(private readonly announcements: AnnouncementsService) {}

  @Get()
  list(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Query({ schema: pageSchema }) { page }: { page: number },
  ): Promise<PostList> {
    return this.announcements.support(caller, id, page);
  }
}
