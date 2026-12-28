import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { Allow, CurrentCaller } from './access.js';
import {
  type IdParam,
  idParamSchema,
  lotSearchSchema,
  nameSchema,
  type Page,
} from './auth-input.js';
import type { Caller } from './caller.js';
import { type LotSearch, LotsService, type LotView } from './lots.service.js';

const lotSchema = z.strictObject({ name: nameSchema('Enter the name of the lot.') });
type LotInput = z.infer<typeof lotSchema>;

/** An HOA Admin keeps their own HOA's list. Residents search it through the join link. */
@Allow('hoa_admin')
@Controller('lots')
export class LotsController {
  constructor(private readonly lots: LotsService) {}

  @Get()
  search(
    @CurrentCaller() caller: Caller,
    @Query({ schema: lotSearchSchema }) query: LotSearch,
  ): Promise<Page<LotView>> {
    return this.lots.search(caller, query);
  }

  @Post()
  add(
    @CurrentCaller() caller: Caller,
    @Body({ schema: lotSchema }) body: LotInput,
  ): Promise<LotView> {
    return this.lots.add(caller, body.name);
  }

  @Patch(':id')
  @HttpCode(204)
  async rename(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: lotSchema }) body: LotInput,
  ): Promise<void> {
    await this.lots.rename(caller, id, body.name);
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
