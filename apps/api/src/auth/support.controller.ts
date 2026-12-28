import { Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { Allow, CurrentCaller } from './access.js';
import {
  type HoaMemberParam,
  hoaMemberParamSchema,
  type IdParam,
  idParamSchema,
  type Page,
  type PageInput,
  pageSchema,
} from './auth-input.js';
import type { Caller } from './caller.js';
import { LeavingService } from './leaving.service.js';
import type { PersonView } from './people.js';
import { type PersonInSupportList, SupportService } from './support.service.js';

/**
 * The Product Owner's support view of one HOA. Read-only, with one exception:
 * erasing a removed person's details.
 */
@Allow('product_owner')
@Controller('hoas/:id/members')
export class SupportController {
  constructor(
    private readonly support: SupportService,
    private readonly leaving: LeavingService,
  ) {}

  @Get()
  list(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Query({ schema: pageSchema }) page: PageInput,
  ): Promise<Page<PersonInSupportList>> {
    return this.support.list(caller, id, page);
  }

  @Get(':memberId')
  open(
    @CurrentCaller() caller: Caller,
    @Param({ schema: hoaMemberParamSchema }) { id, memberId }: HoaMemberParam,
  ): Promise<PersonView> {
    return this.support.open(caller, id, memberId);
  }

  @Post(':memberId/erase')
  @HttpCode(204)
  async erase(
    @CurrentCaller() caller: Caller,
    @Param({ schema: hoaMemberParamSchema }) { id, memberId }: HoaMemberParam,
  ): Promise<void> {
    await this.leaving.eraseForSupport(caller, id, memberId);
  }
}
