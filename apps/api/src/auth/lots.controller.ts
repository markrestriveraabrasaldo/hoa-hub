import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { Allow, CurrentCaller } from './access.js';
import {
  type IdParam,
  idParamSchema,
  idSchema,
  searchSchema,
  nameSchema,
  type Page,
  type PageInput,
  pageSchema,
} from './auth-input.js';
import type { Caller } from './caller.js';
import type { Named } from './areas.service.js';
import { type AdminLotView, type LotSearch, LotsService } from './lots.service.js';

const lotSchema = z.strictObject({
  name: nameSchema('Enter the name of the lot.'),
  /** The village or phase it is in. Can be left out when the HOA has only one. */
  areaId: idSchema('Pick the village or phase this lot is in.').optional(),
});
type LotInput = z.infer<typeof lotSchema>;

/** An HOA Admin keeps their own HOA's list. Residents search it through the join link. */
@Allow('hoa_admin')
@Controller('lots')
export class LotsController {
  constructor(private readonly lots: LotsService) {}

  @Get()
  search(
    @CurrentCaller() caller: Caller,
    @Query({ schema: searchSchema }) query: LotSearch,
  ): Promise<Page<AdminLotView>> {
    return this.lots.search(caller, query);
  }

  /** Where a lot can be, to pick from. */
  @Get('areas')
  areas(
    @CurrentCaller() caller: Caller,
    @Query({ schema: pageSchema }) page: PageInput,
  ): Promise<Page<Named>> {
    return this.lots.areas(caller, page);
  }

  @Post()
  add(
    @CurrentCaller() caller: Caller,
    @Body({ schema: lotSchema }) body: LotInput,
  ): Promise<AdminLotView> {
    return this.lots.add(caller, body);
  }

  @Patch(':id')
  @HttpCode(204)
  async rename(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: lotSchema }) body: LotInput,
  ): Promise<void> {
    await this.lots.change(caller, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<void> {
    await this.lots.remove(caller, id);
  }
}
